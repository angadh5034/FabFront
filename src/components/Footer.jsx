import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./Footer.css";

function Footer() {
  const { isAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleSectionNav = (e, sectionId) => {
    e.preventDefault();
    if (location.pathname !== "/") {
      navigate("/");
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth" });
      }, 80);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="website-footer">
      <div className="container">
        <div className="row g-4 align-items-start">
          {/* Company Information */}
          <div className="col-12 col-md-12 col-lg-5">
            <div className="footer-brand">
              <span className="footer-brand-badge">BF</span>
              <h3>BannegreFabrication</h3>
            </div>
            <p className="mb-0">
              Quality steel fabrication, windows, gates, grills, railings, and custom
              metal designs engineered for durability in homes and businesses.
            </p>
            <div className="footer-highlights">
              <span className="footer-tag">Steel Windows</span>
              <span className="footer-tag">Gates &amp; Doors</span>
              <span className="footer-tag">Grills &amp; Railings</span>
            </div>
          </div>

          {/* Quick Links */}
          <div className="col-12 col-sm-6 col-lg-3">
            <h5>Quick Links</h5>
            <ul>
              <li>
                <a href="#home" onClick={(e) => handleSectionNav(e, "home")}>
                  <i className="bi bi-chevron-right small"></i>Home
                </a>
              </li>
              <li>
                <a href="#works" onClick={(e) => handleSectionNav(e, "works")}>
                  <i className="bi bi-chevron-right small"></i>Our Works
                </a>
              </li>
              <li>
                <a href="#about" onClick={(e) => handleSectionNav(e, "about")}>
                  <i className="bi bi-chevron-right small"></i>About Us
                </a>
              </li>
              <li>
                <a href="#contact" onClick={(e) => handleSectionNav(e, "contact")}>
                  <i className="bi bi-chevron-right small"></i>Contact
                </a>
              </li>
            </ul>
          </div>

          {/* Admin Access */}
          <div className="col-12 col-sm-6 col-lg-4">
            <div className="footer-admin-box">
              <h5 className="mb-2">Admin Portal</h5>
              <p className="mb-3">
                {isAdmin
                  ? "Signed in as admin. Upload, edit, or publish gallery photos."
                  : "Authorized admin users can sign in to manage gallery photos."}
              </p>
              <Link to={isAdmin ? "/photos" : "/login"} className="footer-login-btn">
                <i className={`bi ${isAdmin ? "bi-images" : "bi-shield-lock"}`}></i>
                {isAdmin ? "Manage Photos" : "Admin Login"}
              </Link>
            </div>
          </div>
        </div>

        <hr className="footer-divider" />

        <div className="footer-bottom">
          <p>
            &copy; {new Date().getFullYear()} BannegreFabrication. All Rights Reserved.
          </p>
          <button type="button" className="footer-top-btn" onClick={scrollToTop}>
            <i className="bi bi-arrow-up me-1"></i>Back to Top
          </button>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
