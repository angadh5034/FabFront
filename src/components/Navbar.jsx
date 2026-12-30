import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './Navbar.css';

function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const closeMobileMenu = () => {
    const menu = document.getElementById('navbarMenu');
    if (menu && menu.classList.contains('show')) {
      menu.classList.remove('show');
    }
  };

  const handleSectionNav = (e, sectionId) => {
    e.preventDefault();
    closeMobileMenu();
    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleLogout = async () => {
    closeMobileMenu();
    await logout();
    navigate('/login');
  };

  return (
    <nav className="navbar navbar-dark navbar-expand-lg fixed-top custom-navbar">
      <div className="container">

        {/* Logo */}
        <Link
          className="navbar-brand d-flex align-items-center gap-2"
          to="/"
          onClick={closeMobileMenu}
        >
          <img
            src="/images/bannegare-fabrication-logo.png"
            alt="Bannegare Fabrication Logo"
            className="navbar-logo-img"
          />
          <span>BannegreFebrication</span>
        </Link>

        {/* Toggle Button */}
        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#navbarMenu"
          aria-controls="navbarMenu"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon"></span>
        </button>

        {/* Navbar Links */}
        <div className="collapse navbar-collapse" id="navbarMenu">
          <ul className="navbar-nav ms-auto align-items-lg-center">

            <li className="nav-item">
              <a
                className={`nav-link ${location.pathname === '/' ? 'active' : ''}`}
                href="#home"
                onClick={(e) => handleSectionNav(e, 'home')}
              >
                Home
              </a>
            </li>

            <li className="nav-item">
              <a
                className="nav-link"
                href="#works"
                onClick={(e) => handleSectionNav(e, 'works')}
              >
                Our Works
              </a>
            </li>

            <li className="nav-item">
              <a
                className="nav-link"
                href="#about"
                onClick={(e) => handleSectionNav(e, 'about')}
              >
                About
              </a>
            </li>

            <li className="nav-item">
              <a
                className="nav-link"
                href="#contact"
                onClick={(e) => handleSectionNav(e, 'contact')}
              >
                Contact
              </a>
            </li>

            {isAdmin && (
              <li className="nav-item">
                <Link
                  className={`nav-link ${location.pathname === '/photos' ? 'active' : ''}`}
                  to="/photos"
                  onClick={closeMobileMenu}
                >
                  Admin Photos
                </Link>
              </li>
            )}

            {user ? (
              <li className="nav-item d-flex align-items-center gap-2 ms-lg-3 mt-2 mt-lg-0">
                <span className="badge bg-primary px-3 py-2">
                  {user.username}{isAdmin ? ' (Admin)' : ''}
                </span>
                <button
                  type="button"
                  className="btn btn-outline-light btn-sm"
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </li>
            ) : (
              <li className="nav-item">
                <Link
                  className={`nav-link ${location.pathname === '/login' ? 'active' : ''}`}
                  to="/login"
                  onClick={closeMobileMenu}
                >
                  Login
                </Link>
              </li>
            )}

          </ul>
        </div>

      </div>
    </nav>
  );
}

export default Navbar;
