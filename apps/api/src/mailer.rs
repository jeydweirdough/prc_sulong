//! Outgoing email. `SmtpMailer` in staging/production (SMTP_* env), `LogMailer` in dev, `MemoryMailer` in tests.

#[derive(Clone, Debug)]
pub struct OutgoingEmail {
    pub to: String,
    pub subject: String,
    pub body: String,
    /// The action link, if any (verification, password reset).
    pub link: Option<String>,
}

pub trait Mailer: Send + Sync {
    /// Queue an email. Implementations must not block the request; spawn if IO is needed.
    fn send(&self, email: OutgoingEmail);
}

/// Dev mailer: logs the email and its link through tracing instead of sending it.
pub struct LogMailer;

impl Mailer for LogMailer {
    fn send(&self, email: OutgoingEmail) {
        tracing::info!(
            to = %email.to,
            subject = %email.subject,
            link = email.link.as_deref().unwrap_or(""),
            "dev mailer: email not sent, link logged"
        );
    }
}

/// Test mailer: keeps sent emails in memory.
#[derive(Default)]
pub struct MemoryMailer {
    pub sent: std::sync::Mutex<Vec<OutgoingEmail>>,
}

impl Mailer for MemoryMailer {
    fn send(&self, email: OutgoingEmail) {
        if let Ok(mut v) = self.sent.lock() {
            v.push(email);
        }
    }
}

/// SMTP mailer (any provider with SMTP: Brevo, Resend, Mailgun, SES, Google Workspace...).
/// Sends on a background task so requests never wait on the mail server; failures are logged.
pub struct SmtpMailer {
    transport: lettre::AsyncSmtpTransport<lettre::Tokio1Executor>,
    from: lettre::message::Mailbox,
}

impl SmtpMailer {
    pub fn new(cfg: &crate::config::SmtpConfig) -> Result<Self, String> {
        use lettre::transport::smtp::authentication::Credentials;
        use lettre::{AsyncSmtpTransport, Tokio1Executor};
        let from = cfg
            .from
            .parse()
            .map_err(|e| format!("SMTP_FROM is not a valid address ({e})"))?;
        let builder = match cfg.security.as_str() {
            "tls" => AsyncSmtpTransport::<Tokio1Executor>::relay(&cfg.host),
            "none" => Ok(AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(
                &cfg.host,
            )),
            _ => AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&cfg.host),
        }
        .map_err(|e| format!("SMTP_HOST is not usable ({e})"))?;
        let mut builder = builder
            .port(cfg.port)
            .timeout(Some(std::time::Duration::from_secs(20)));
        if let (Some(u), Some(p)) = (&cfg.username, &cfg.password) {
            builder = builder.credentials(Credentials::new(u.clone(), p.clone()));
        }
        Ok(Self {
            transport: builder.build(),
            from,
        })
    }

    /// Check the connection and login once at startup, so a bad SMTP setup shows in the logs early.
    pub async fn verify(&self) -> Result<(), String> {
        match self.transport.test_connection().await {
            Ok(true) => Ok(()),
            Ok(false) => Err("SMTP server did not accept the connection".into()),
            Err(e) => Err(e.to_string()),
        }
    }
}

impl Mailer for SmtpMailer {
    fn send(&self, email: OutgoingEmail) {
        use lettre::AsyncTransport;
        let to = match email.to.parse::<lettre::message::Mailbox>() {
            Ok(to) => to,
            Err(e) => {
                tracing::error!(error = %e, "email not sent: bad recipient address");
                return;
            }
        };
        let message = match lettre::Message::builder()
            .from(self.from.clone())
            .to(to)
            .subject(email.subject.clone())
            .header(lettre::message::header::ContentType::TEXT_PLAIN)
            .body(email.body.clone())
        {
            Ok(m) => m,
            Err(e) => {
                tracing::error!(error = %e, "email not sent: could not build message");
                return;
            }
        };
        let transport = self.transport.clone();
        let subject = email.subject;
        tokio::spawn(async move {
            match transport.send(message).await {
                Ok(_) => tracing::info!(subject = %subject, "email sent"),
                Err(e) => tracing::error!(subject = %subject, error = %e, "email send failed"),
            }
        });
    }
}
