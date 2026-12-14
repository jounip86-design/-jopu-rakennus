module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      success: false,
      error: "Method not allowed"
    });
  }

  const allowedOrigins = [
    "https://jopurakennus.fi",
    "https://www.jopurakennus.fi"
  ];

  if (!allowedOrigins.includes(req.headers.origin)) {
    return res.status(403).json({
      success: false,
      error: "Forbidden"
    });
  }

  try {
    const data =
      typeof req.body === "string"
        ? JSON.parse(req.body)
        : req.body;

    if (!data || typeof data !== "object") {
      return res.status(400).json({
        success: false,
        error: "Virheellinen lomake."
      });
    }

    const clean = (value, max = 500) =>
      typeof value === "string"
        ? value.trim().slice(0, max)
        : "";

    const name = clean(data.name, 150);
    const phone = clean(data.phone, 50);
    const email = clean(data.email, 254);
    const location = clean(data.location, 150);
    const customer = clean(data.customer);
    const service = clean(data.service);
    const size = clean(data.size);
    const schedule = clean(data.schedule);
    const message = clean(data.message, 5000);

    if (data.website) {
      return res.status(400).json({
        success: false,
        error: "Virheellinen lähetys."
      });
    }

    if (!name || !phone || !location || !message) {
      return res.status(400).json({
        success: false,
        error: "Täytä kaikki pakolliset kentät."
      });
    }

    if (
      email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return res.status(400).json({
        success: false,
        error: "Tarkista sähköpostiosoite."
      });
    }

    if (data.privacy !== true) {
      return res.status(400).json({
        success: false,
        error: "Hyväksy tietosuojaseloste."
      });
    }

    if (!process.env.RESEND_API_KEY) {
      return res.status(500).json({
        success: false,
        error: "Palvelimen asetuksissa on virhe."
      });
    }

    const text = [
      "UUSI TARJOUSPYYNTÖ",
      "JOPU Rakennus Oy",
      "",
      "Nimi: " + name,
      "Puhelin: " + phone,
      "Sähköposti: " + (email || "Ei annettu"),
      "Paikkakunta: " + location,
      "Asiakastyyppi: " + customer,
      "Työn tyyppi: " + service,
      "Kohteen koko: " + size,
      "Toivottu ajankohta: " + schedule,
      "",
      "TYÖN KUVAUS:",
      message,
      "",
      "Lähetetty jopurakennus.fi-sivustolta."
    ].join("\n");

    const payload = {
      from: "JOPU Rakennus <tarjouspyynnot@jopurakennus.fi>",
      to: ["jopurakennus@gmail.com"],
      subject: "Uusi tarjouspyyntö - JOPU Rakennus",
      text: text
    };

    if (email) {
      payload.reply_to = email;
    }

    const response = await fetch(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization:
            "Bearer " + process.env.RESEND_API_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000)
      }
    );

    if (!response.ok) {
      console.error("Resend error:", response.status);

      return res.status(502).json({
        success: false,
        error: "Lähetys epäonnistui. Yritä uudelleen."
      });
    }

    return res.status(200).json({
      success: true
    });

  } catch (error) {
    console.error("Contact API error:", error.name);

    return res.status(500).json({
      success: false,
      error: "Lähetys epäonnistui. Yritä uudelleen."
    });
  }
};
