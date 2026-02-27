require('dotenv').config();
const express = require('express');
const cors = require('cors');
const nodemailer = require('nodemailer');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const Quote = require('inspirational-quotes');

const app = express();
const PORT = process.env.PORT || 3200;
const FACTS_FILE = path.join(__dirname, 'sent_facts.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads');

// Ensure uploads directory exists
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Multer config for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e6);
    cb(null, unique + path.extname(file.originalname));
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype.split('/')[1]);
    cb(null, ext && mime);
  },
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── SMTP transporter ──
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// ── helpers ──
function readFacts() {
  try {
    const data = fs.readFileSync(FACTS_FILE, 'utf-8');
    return JSON.parse(data);
  } catch {
    return [];
  }
}

function writeFacts(facts) {
  fs.writeFileSync(FACTS_FILE, JSON.stringify(facts, null, 2), 'utf-8');
}



function buildEmailHTML(fact, subject, hasImage = false, quote = "") {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>

<body style="margin:0;padding:0;background-color:#f8fafc;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#334155;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 10px;">
    <tr>
      <td align="center">

        <!-- Main Container Card -->
        <table role="presentation" width="900" cellpadding="0" cellspacing="0"
          style="max-width:900px;width:100%;background-color:#ffffff;border-radius:24px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 10px 25px rgba(0,0,0,0.05);">

          <!-- Header Banner -->
          <tr>
            <td style="background:linear-gradient(135deg,#e0e7ff 0%,#f5f3ff 100%);padding:50px 40px;text-align:center;border-bottom:1px solid #f1f5f9;">
              <div style="font-size:64px;margin-bottom:15px;line-height:1;">🎈</div>

              <h1 style="margin:0;color:#4f46e5;font-size:32px;font-weight:800;letter-spacing:-0.5px;">
                Something Cool for You!
              </h1>

              ${quote ? `
              <div style="margin-top:20px;color:#94a3b8;font-size:15px;font-style:italic;max-width:600px;display:inline-block;line-height:1.5;">
                &ldquo;${quote}&rdquo;
              </div>` : ''}
            </td>
          </tr>

          <!-- Main Content Section (NO OUTER PADDING / NO CONTAINER SPACE) -->
          <tr>
            <td style="padding:0;">

              <!-- DID YOU KNOW CARD (FULL-BLEED) -->
              <div style="
                background-color:#f1f5f9;
                border:3px dashed #c7d2fe;
                border-radius:0;
                overflow:hidden;
              ">

                <!-- Image on Top (Full Width) -->
                ${hasImage ? `
                <div style="line-height:0;">
                  <img src="cid:factimage"
                       alt="Amazing fact image"
                       style="width:100%;height:auto;display:block;border:0;outline:none;text-decoration:none;" />
                </div>
                ` : ''}

                <!-- Content -->
                <div style="padding:35px 40px 40px;">

                  <div style="font-size:22px;margin:0 0 15px;color:#6366f1;font-weight:800;">
                    Did you know?
                  </div>

                  <div style="margin:0;color:#1e293b;font-size:20px;line-height:1.7;font-weight:500;">
                    ${fact}
                  </div>

                </div>
              </div>

            </td>
          </tr>

          <!-- Cute Closing Area -->
          <tr>
            <td style="padding:30px 40px 50px;text-align:center;">
              <div style="margin:0 auto 30px;display:inline-block;background-color:#fdf2f8;color:#ec4899;padding:10px 20px;border-radius:999px;font-size:14px;font-weight:700;letter-spacing:0.5px;">
                STAY CURIOUS 🌈
              </div>

              <p style="margin:0;color:#94a3b8;font-size:16px;line-height:1.6;font-weight:400;">
                Because simple facts make life much more fun! <br/>
                Hope this made your day a tiny bit brighter.
              </p>
            </td>
          </tr>

          <!-- Simple Footer -->
          <tr>
            <td style="background-color:#f8fafc;padding:25px 30px;text-align:center;border-top:1px solid #f1f5f9;">
              <p style="margin:0;color:#cbd5e1;font-size:12px;font-weight:500;">
                Sent with 🍭 by <strong style="color:#94a3b8;">Abhik</strong>
              </p>
            </td>
          </tr>

        </table>

      </td>
    </tr>
  </table>
</body>
</html>`;
}

// ── Routes ──

// Send a fact email (with optional image)
app.post('/api/send', upload.single('image'), async (req, res) => {
  const { fact, recipientEmail } = req.body;

  if (!fact || !fact.trim()) {
    return res.status(400).json({ error: 'Fact is required.' });
  }

  const to = (recipientEmail && recipientEmail.trim()) || process.env.EMAIL_TO;
  if (!to) {
    return res.status(400).json({ error: 'Recipient email is required.' });
  }

  // Get current facts to determine the next fact number
  const facts = readFacts();
  const factNumber = facts.length + 1;

  // Format current date
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  const dateStr = `${day}/${month}/${year}`;

  // Generate dynamic subject
  const emailSubject = `Fact #${factNumber + 54}  - ${dateStr}`;
  const randomQuote = Quote.getQuote();
  const quoteText = `${randomQuote.text} - ${randomQuote.author}`;

  const hasImage = !!req.file;

  // Build attachments array
  const attachments = [];
  if (hasImage) {
    attachments.push({
      filename: req.file.originalname,
      path: req.file.path,
      cid: 'factimage',
    });
  }

  try {
    await transporter.sendMail({
      from: `"Aasrita's Quickbits" <${process.env.EMAIL_USER}>`,
      to,
      subject: emailSubject,
      html: buildEmailHTML(fact.trim(), emailSubject, hasImage, quoteText),
      attachments,
    });

    const record = {
      id: Date.now(),
      fact: fact.trim(),
      subject: emailSubject,
      recipient: to,
      sentAt: now.toISOString(),
      image: hasImage ? req.file.filename : null,
      factNumber: factNumber
    };

    facts.unshift(record);
    writeFacts(facts);

    res.json({ success: true, record });
  } catch (err) {
    console.error('Email send error:', err);
    res.status(500).json({ error: 'Failed to send email. Check your SMTP credentials.' });
  }
});

// Get all sent facts
app.get('/api/facts', (req, res) => {
  res.json(readFacts());
});

// Serve uploaded images
app.use('/uploads', express.static(UPLOADS_DIR));

// Fallback to index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🚀 Amazing Facts Mailer running at http://localhost:${PORT}`);
});
