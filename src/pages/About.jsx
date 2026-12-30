
import "./About.css";

function About() {
    return (
        <div className="about-container" id="about">

            {/* About Header */}


            {/* About Content */}
            <div className="container">
                <div className="row align-items-center g-5">

                    <div className="col-md-6">
                        <div className="about-image">
                            <img
                                src="/images/Modern Villa at Sunset.png"
                                alt="Fabrication Work"
                            />
                        </div>
                    </div>

                    <div className="col-md-6">
                        <div className="about-content">
                            <h3>Welcome to Bannegre Fabrication</h3>

                            <p>
                                We specialize in iron and steel fabrication,
                                welding, industrial sheds, gates, grills and
                                customized metal structures.
                            </p>

                            <p>
                                Our goal is to provide strong, durable and
                                reliable fabrication solutions with quality
                                workmanship and customer satisfaction.
                            </p>

                            <div className="about-features">
                                <div>✓ Quality Work</div>
                                <div>✓ Strong Materials</div>
                                <div>✓ Skilled Fabrication</div>
                                <div>✓ Customer Satisfaction</div>
                            </div>

                            <a href="#contact" className="about-btn">
                                Contact Us
                            </a>
                        </div>
                    </div>

                </div>

                {/* Services */}
                <div className="about-services">
                    <h3>What We Do</h3>

                    <div className="row g-4">

                        <div className="col-md-4">
                            <div className="about-service-card">
                                <h4>Iron Welding</h4>
                                <p>Strong and reliable iron welding solutions.</p>
                            </div>
                        </div>

                        <div className="col-md-4">
                            <div className="about-service-card">
                                <h4>Steel Fabrication</h4>
                                <p>Customized steel fabrication and structures.</p>
                            </div>
                        </div>

                        <div className="col-md-4">
                            <div className="about-service-card">
                                <h4>Shed Construction</h4>
                                <p>Industrial and commercial shed construction.</p>
                            </div>
                        </div>

                    </div>
                </div>

            </div>
        </div>
    );
}

export default About;
