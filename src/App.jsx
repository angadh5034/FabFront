import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom';

import { APP_BASENAME } from './config/siteConfig';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import ProtectedAdminRoute from './components/ProtectedAdminRoute';
import Home from './pages/Home';
import About from './pages/About';
import OurWorks from './pages/OurWorks';
import Contact from './pages/Contact';
import Footer from './components/Footer';
import Login from './pages/Login';
import PhotoManager from './pages/PhotoManager';

function MainPage() {
  return (
    <>
      <Home />

      <section id="works">
        <OurWorks />
      </section>

      <section id="about">
        <About />
      </section>

      <section id="contact">
        <Contact />
      </section>
    </>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={APP_BASENAME}>
        <Navbar />

        <Routes>
          <Route path="/" element={<MainPage />} />
          <Route path="/login" element={<Login />} />
          <Route
            path="/photos"
            element={
              <ProtectedAdminRoute>
                <PhotoManager />
              </ProtectedAdminRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        <Footer />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
