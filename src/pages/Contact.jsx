
import "./Contact.css";

function Contact() {
  return (
    <div className="contact-container">
      <div className="contact-header">
        <h1>Contact Us</h1>
        <p>Have a project in mind? Let's discuss your requirements.</p>
      </div>

      <div className="contact-content">
        <div className="contact-info">
          <h2>Get in Touch</h2>

          <div className="info-item">
            <h3>📍 Our Shop</h3>
            <p>Below Ghagre Hospital,
              Karanja(Ghadge), District Wardha,
              Maharashtra, India – PIN Code:442203.</p>
          </div>

          <div className="info-item">
            <h3>📞 Phone</h3>
            <p>+91 9850246474 </p>
          </div>

          <div className="info-item">
            <h3>✉️ Email</h3>
            <p>Bannagarefabrication@gmail.com</p>
          </div>


          <div className="map-box">
            <iframe
              title="Our Shop Location"
              src="https://maps.google.com/maps?q=21.1614433,78.4051144&z=17&output=embed"
              width="100%"
              height="280"
              style={{ border: 0 }}
              allowFullScreen
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            ></iframe>

            <a
              href="https://www.google.com/maps/dir/?api=1&destination=21.1614433,78.4051144"
              target="_blank"
              rel="noopener noreferrer"
              className="directions-btn"
            >
              Get Directions
            </a>
          </div>

        </div>
      </div>
    </div>
  );
}

export default Contact;
