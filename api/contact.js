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

    // Roskapostisuojaus

    if (data.website) {

      return res.status(400).json({
        success: false,
        error: "Virheellinen lähetys."
      });

    }

    // Pakolliset kentät

    if (!name || !phone || !location || !message) {

      return res.status(400).json({
        success: false,
        error: "Täytä kaikki pakolliset kentät."
      });

    }

    // Sähköpostiosoitteen tarkistus

    if (
      email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {

      return res.status(400).json({
        success: false,
        error: "Tarkista sähköpostiosoite."
      });

    }

    // Tietosuojaseloste

    if (data.privacy !== true) {

      return res.status(400).json({
        success: false,
        error: "Hyväksy tietosuojaseloste."
      });

    }

    // Resend API-avain

    const apiKey =
      (process.env.RESEND_API_KEY || "").trim();

    if (!apiKey || !apiKey.startsWith("re_")) {

      console.error(
        "RESEND_API_KEY missing or invalid format"
      );

      return res.status(500).json({
        success: false,
        error: "Palvelimen asetuksissa on virhe."
      });

    }

    // Sähköpostin sisältö

    const text = [

      "UUSI TARJOUSPYYNTÖ",
      "JOPU Rakennus Oy",
      "",
      "================================",
      "",
      "Nimi: " + name,
      "Puhelin: " + phone,
      "Sähköposti: " + (email || "Ei annettu"),
      "Paikkakunta: " + location,
      "Asiakastyyppi: " + (customer || "Ei annettu"),
      "Työn tyyppi: " + (service || "Ei annettu"),
      "Kohteen koko: " + (size || "Ei annettu"),
      "Toivottu ajankohta: " + (schedule || "Ei annettu"),
      "",
      "================================",
      "",
      "TYÖN KUVAUS:",
      "",
      message,
      "",
      "================================",
      "",
      "Lähetetty verkkosivustolta:",
      "https://www.jopurakennus.fi"

    ].join("\n");

    // Resend sähköpostiasetukset

    const payload = {

      from: "JOPU Rakennus <tarjouspyynnot@jopurakennus.fi>",

      to: [
        "jopurakennus@gmail.com"
      ],

      subject: "Uusi tarjouspyyntö - JOPU Rakennus",

      text: text

    };

    if (email) {

      payload.reply_to = email;

    }

    console.log("Contact API: sending email");

    // Lähetetään sähköposti

    const response = await fetch(

      "https://api.resend.com/emails",

      {

        method: "POST",

        headers: {

          "Authorization": "Bearer " + apiKey,

          "Content-Type": "application/json",

          "Accept": "application/json"

        },

        body: JSON.stringify(payload),

        signal: AbortSignal.timeout(10000)

      }

    );

    // Luetaan Resendin vastaus

    let result = {};

    try {

      result = await response.json();

    } catch (error) {

      console.error(
        "Resend response was not valid JSON"
      );

    }

    // Tarkempi virheloki

    if (!response.ok) {

      const safeMessage = String(
        result?.message || "Unknown Resend error"
      )
        .replace(/re_[A-Za-z0-9_-]+/g, "[REDACTED]")
        .replace(
          /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
          "[EMAIL]"
        )
        .slice(0, 500);

      console.error("Resend error:", {

        status: response.status,

        name: String(
          result?.name || "unknown"
        ).slice(0, 100),

        message: safeMessage

      });

      return res.status(502).json({

        success: false,

        error:
          "Lähetys epäonnistui. Yritä uudelleen tai soita 040 046 4551."

      });

    }

    // Varmistetaan onnistunut lähetys

    if (!result || !result.id) {

      console.error(
        "Resend returned no email ID"
      );

      return res.status(502).json({

        success: false,

        error: "Lähetyksen vahvistusta ei saatu."

      });

    }

    console.log(
      "Resend accepted email:",
      result.id
    );

    return res.status(200).json({

      success: true

    });

  } catch (error) {

    console.error(

      "Contact API error:",

      error.name

    );

    return res.status(500).json({

      success: false,

      error:
        "Lähetys epäonnistui. Yritä uudelleen tai soita 040 046 4551."

    });

  }

};
