import { useCallback, useEffect, useState } from "react";
import apiClient, { extractErrorMessage } from "../api/apiClient";
import { API_ENDPOINTS, resolveApiUrl } from "../api/config";
import CachedLazyImage from "../components/CachedLazyImage";
import { OurWorksSkeleton } from "../components/HomeGallerySkeleton";
import {
  buildPhotoVersionKey,
  getCachedLatestProjects,
  saveCachedLatestProjects,
} from "../utils/homeImageCache";
import "./OurWorks.css";

const LATEST_PROJECTS_LIMIT = 3;

function OurWorks() {
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [syncAttempt, setSyncAttempt] = useState(0);

    const fetchProjects = useCallback(async () => {
        setError("");
        try {
            const res = await apiClient.get(API_ENDPOINTS.PUBLIC_RECORDS_LATEST);
            const latest = Array.isArray(res.data) ? res.data.slice(0, LATEST_PROJECTS_LIMIT) : [];
            setRecords(latest);
            setSyncAttempt((prev) => prev + 1);
            await saveCachedLatestProjects(latest, resolveApiUrl);
        } catch (err) {
            setError(extractErrorMessage(err, "Unable to load projects from server."));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;

        getCachedLatestProjects()
            .then(({ records: cached }) => {
                if (active && Array.isArray(cached) && cached.length > 0) {
                    setRecords(cached.slice(0, LATEST_PROJECTS_LIMIT));
                    setLoading(false);
                }
            })
            .finally(() => {
                if (!active) return;
                apiClient
                    .get(API_ENDPOINTS.PUBLIC_RECORDS_LATEST)
                    .then((res) => {
                        if (active) {
                            const latest = Array.isArray(res.data)
                                ? res.data.slice(0, LATEST_PROJECTS_LIMIT)
                                : [];
                            setRecords(latest);
                            setError("");
                            setSyncAttempt((prev) => prev + 1);
                            saveCachedLatestProjects(latest, resolveApiUrl);
                        }
                    })
                    .catch((err) => {
                        if (active) {
                            setError(extractErrorMessage(err, "Unable to load projects from server."));
                        }
                    })
                    .finally(() => {
                        if (active) setLoading(false);
                    });
            });

        return () => {
            active = false;
        };
    }, []);

    const handleRetry = () => {
        if (records.length === 0) {
            setLoading(true);
        }
        fetchProjects();
    };

    return (
        <div className="works-container" id="works">
            <div className="container">
                {/* Introduction */}
                <div className="works-intro">
                    <h3>Our Latest Projects</h3>
                    <p>
                        We take pride in delivering quality iron and
                        steel fabrication, welding and shed construction
                        projects with strong workmanship.
                    </p>
                </div>

                {error && records.length > 0 && (
                    <div
                        className="alert alert-warning d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4"
                        role="alert"
                    >
                        <span>Showing cached projects. {error}</span>
                        <button
                            type="button"
                            className="btn btn-outline-dark btn-sm"
                            onClick={handleRetry}
                        >
                            Retry
                        </button>
                    </div>
                )}

                {/* Project Gallery */}
                {loading && records.length === 0 ? (
                    <OurWorksSkeleton count={LATEST_PROJECTS_LIMIT} />
                ) : error && records.length === 0 ? (
                    <div className="card p-4 text-center mx-auto" style={{ maxWidth: "520px", borderRadius: "12px" }} role="alert">
                        <h5 className="mb-2 text-dark fw-bold">Unable to load projects</h5>
                        <p className="text-muted mb-3">{error}</p>
                        <div>
                            <button type="button" className="btn btn-primary px-4" onClick={handleRetry}>
                                Retry
                            </button>
                        </div>
                    </div>
                ) : records.length === 0 ? (
                    <div className="card p-4 text-center mx-auto text-muted" style={{ maxWidth: "520px", borderRadius: "12px" }}>
                        Published projects will appear here once added by an administrator.
                    </div>
                ) : (
                    <div className="row g-4">
                        {records.map((project) => {
                            const primaryPhoto = project.photos?.[0];
                            const title = project.title || project.categoryName;
                            return (
                                <div className="col-12 col-sm-6 col-lg-4" key={project.id}>
                                    <div className="work-card h-100">
                                        <div className="work-image">
                                            <CachedLazyImage
                                                src={primaryPhoto ? resolveApiUrl(primaryPhoto.imageUrl) : ""}
                                                alt={title}
                                                versionKey={
                                                    primaryPhoto ? buildPhotoVersionKey(project, primaryPhoto) : ""
                                                }
                                                syncAttempt={syncAttempt}
                                            />

                                            <div className="work-overlay">
                                                <h4>{title}</h4>
                                                <span>{project.categoryName}</span>
                                            </div>
                                        </div>

                                        <div className="work-details">
                                            <h5>{title}</h5>
                                            <p>
                                                {project.categoryName}
                                                {project.width != null && project.height != null
                                                    ? ` · ${project.width} × ${project.height} ${project.unit || ""}`
                                                    : ""}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Bottom Section */}
                <div className="works-bottom">
                    <h3>Have a Project in Mind?</h3>
                    <p>
                        Let's build something strong and reliable together.
                    </p>
                    <a href="#contact" className="works-btn">
                        Contact Us
                    </a>
                </div>
            </div>
        </div>
    );
}

export default OurWorks;
