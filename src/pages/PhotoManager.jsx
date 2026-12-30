import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient, { extractErrorMessage } from '../api/apiClient';
import { API_ENDPOINTS, resolveApiUrl } from '../api/config';
import CachedLazyImage from '../components/CachedLazyImage';
import {
  PhotoManagerCategoryChipsSkeleton,
  PhotoManagerDashboardSkeleton,
  PhotoManagerRecordsSkeleton,
} from '../components/HomeGallerySkeleton';
import { useAuth } from '../context/AuthContext';
import { saveCachedGalleryData } from '../utils/homeImageCache';
import './PhotoManager.css';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_BATCH_SIZE_BYTES = 50 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const UNITS = ['ft', 'in', 'cm', 'mm', 'm'];

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validateFile(file) {
  const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
  if (!ALLOWED_EXTENSIONS.has(ext) || (file.type && !ALLOWED_MIME_TYPES.has(file.type.toLowerCase()))) {
    return `'${file.name}' has an unsupported format. Allowed: JPG, JPEG, PNG, WebP.`;
  }
  if (file.size <= 0) {
    return `'${file.name}' is empty.`;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `'${file.name}' exceeds the 10 MB per-image limit.`;
  }
  return null;
}

function PhotoManager() {
  const { user, isAdmin, loading: authLoading } = useAuth();

  const [categories, setCategories] = useState([]);
  const [records, setRecords] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'published' | 'unpublished'
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [recordsError, setRecordsError] = useState('');
  const [busyRecordId, setBusyRecordId] = useState(null);

  // Upload form state
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [height, setHeight] = useState('');
  const [width, setWidth] = useState('');
  const [unit, setUnit] = useState('ft');
  const [quantity, setQuantity] = useState('1');
  const [description, setDescription] = useState('');
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadAlert, setUploadAlert] = useState(null);
  const [galleryAlert, setGalleryAlert] = useState(null);

  // Edit modal state
  const [editingRecord, setEditingRecord] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editShowNewCategory, setEditShowNewCategory] = useState(false);
  const [editNewCategoryName, setEditNewCategoryName] = useState('');
  const [editHeight, setEditHeight] = useState('');
  const [editWidth, setEditWidth] = useState('');
  const [editUnit, setEditUnit] = useState('ft');
  const [editQuantity, setEditQuantity] = useState('1');
  const [editDescription, setEditDescription] = useState('');
  const [editPublished, setEditPublished] = useState(true);
  const [editAlert, setEditAlert] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Lightbox state
  const [lightbox, setLightbox] = useState(null);

  const fileInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const replaceIndexRef = useRef(null);
  const selectedFilesRef = useRef([]);

  useEffect(() => {
    selectedFilesRef.current = selectedFiles;
  }, [selectedFiles]);

  useEffect(() => {
    return () => {
      selectedFilesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const loadCategories = useCallback(async () => {
    const res = await apiClient.get(API_ENDPOINTS.CATEGORIES);
    setCategories(res.data);
    setLoadingCategories(false);
  }, []);

  const loadRecords = useCallback(async () => {
    const params = {};
    if (selectedCategoryId) params.categoryId = selectedCategoryId;
    if (statusFilter === 'published') params.published = true;
    if (statusFilter === 'unpublished') params.published = false;
    if (searchQuery.trim()) params.search = searchQuery.trim();
    const res = await apiClient.get(API_ENDPOINTS.RECORDS, { params });
    setRecords(res.data);
    setRecordsError('');
    setLoadingRecords(false);
  }, [selectedCategoryId, statusFilter, searchQuery]);

  const refreshAll = useCallback(async () => {
    if (!user || !isAdmin) return;
    try {
      await Promise.all([loadCategories(), loadRecords()]);
      // Keep the public visitor IndexedDB cache updated whenever admin adds, edits, publishes, or deletes photos
      Promise.all([
        apiClient.get(API_ENDPOINTS.PUBLIC_CATEGORIES),
        apiClient.get(API_ENDPOINTS.PUBLIC_RECORDS_PAGED, { params: { page: 0, size: 6 } }),
        apiClient.get(API_ENDPOINTS.PUBLIC_RECORDS_LATEST),
      ])
        .then(([catRes, recRes, latestRes]) =>
          saveCachedGalleryData(
            Array.isArray(catRes.data) ? catRes.data : [],
            Array.isArray(recRes.data?.content) ? recRes.data.content : [],
            resolveApiUrl,
            Array.isArray(latestRes.data) ? latestRes.data : []
          )
        )
        .catch(() => {});
    } catch (err) {
      setGalleryAlert({ type: 'danger', message: extractErrorMessage(err) });
    }
  }, [user, isAdmin, loadCategories, loadRecords]);

  useEffect(() => {
    if (!user || !isAdmin) return undefined;
    let active = true;
    apiClient
      .get(API_ENDPOINTS.CATEGORIES)
      .then((res) => {
        if (active) {
          setCategories(res.data);
          setLoadingCategories(false);
        }
      })
      .catch((err) => {
        if (active) {
          setLoadingCategories(false);
          setGalleryAlert({ type: 'danger', message: extractErrorMessage(err) });
        }
      });
    return () => {
      active = false;
    };
  }, [user, isAdmin]);

  useEffect(() => {
    if (!user || !isAdmin) return undefined;
    const timer = setTimeout(() => {
      setLoadingRecords(true);
      loadRecords().catch((err) => {
        setLoadingRecords(false);
        const msg = extractErrorMessage(err);
        setRecordsError(msg);
      });
    }, 180);
    return () => clearTimeout(timer);
  }, [user, isAdmin, loadRecords]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (lightbox) {
        if (e.key === 'Escape') setLightbox(null);
        if (e.key === 'ArrowLeft' && lightbox.photos.length > 1) {
          setLightbox((prev) => ({
            ...prev,
            index: (prev.index - 1 + prev.photos.length) % prev.photos.length,
          }));
        }
        if (e.key === 'ArrowRight' && lightbox.photos.length > 1) {
          setLightbox((prev) => ({
            ...prev,
            index: (prev.index + 1) % prev.photos.length,
          }));
        }
      } else if (editingRecord && e.key === 'Escape') {
        setEditingRecord(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightbox, editingRecord]);

  const addFiles = (fileList) => {
    setUploadAlert(null);
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    let runningBytes = selectedFiles.reduce((sum, item) => sum + item.file.size, 0);
    const nextItems = [];
    let firstError = null;

    for (const file of incoming) {
      const err = validateFile(file);
      if (err) {
        if (!firstError) firstError = err;
        continue;
      }
      if (runningBytes + file.size > MAX_BATCH_SIZE_BYTES) {
        if (!firstError) {
          firstError = `Cannot add '${file.name}': total upload batch exceeds 50 MB.`;
        }
        continue;
      }
      runningBytes += file.size;
      nextItems.push({ file, previewUrl: URL.createObjectURL(file) });
    }

    if (firstError) {
      setUploadAlert({ type: 'danger', message: firstError });
    }
    if (nextItems.length > 0) {
      setSelectedFiles((prev) => [...prev, ...nextItems]);
    }
  };

  const replaceFileAt = (index, newFile) => {
    setUploadAlert(null);
    if (!newFile || index == null || index < 0 || index >= selectedFiles.length) return;
    const err = validateFile(newFile);
    if (err) {
      setUploadAlert({ type: 'danger', message: err });
      return;
    }
    const otherBytes = selectedFiles.reduce(
      (sum, item, idx) => (idx === index ? sum : sum + item.file.size),
      0
    );
    if (otherBytes + newFile.size > MAX_BATCH_SIZE_BYTES) {
      setUploadAlert({ type: 'danger', message: 'Total upload batch exceeds the 50 MB limit.' });
      return;
    }
    setSelectedFiles((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        URL.revokeObjectURL(item.previewUrl);
        return { file: newFile, previewUrl: URL.createObjectURL(newFile) };
      })
    );
  };

  const removeFileAt = (index) => {
    setSelectedFiles((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const clearSelection = () => {
    selectedFiles.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setSelectedFiles([]);
  };

  const handleCreateCategory = async (nameInput, onCreated, setAlert) => {
    setAlert(null);
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setAlert({ type: 'danger', message: 'Please enter a category name.' });
      return;
    }
    try {
      const res = await apiClient.post(API_ENDPOINTS.CATEGORIES, { name: trimmed });
      await loadCategories();
      onCreated(String(res.data.id));
    } catch (err) {
      setAlert({ type: 'danger', message: extractErrorMessage(err) });
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setUploadAlert(null);

    if (selectedFiles.length === 0) {
      setUploadAlert({ type: 'danger', message: 'Please select at least one photo to upload.' });
      return;
    }
    if (!categoryId) {
      setUploadAlert({ type: 'danger', message: 'Please select or create a category.' });
      return;
    }

    const formData = new FormData();
    selectedFiles.forEach((item) => formData.append('photos', item.file));
    if (title.trim()) formData.append('title', title.trim());
    formData.append('categoryId', categoryId);
    if (height !== '') formData.append('height', height);
    if (width !== '') formData.append('width', width);
    if (height !== '' || width !== '') formData.append('unit', unit);
    if (quantity !== '') formData.append('quantity', quantity);
    if (description.trim()) formData.append('description', description.trim());
    formData.append('published', String(publishImmediately));

    setUploading(true);
    try {
      await apiClient.post(API_ENDPOINTS.RECORDS, formData);
      clearSelection();
      setTitle('');
      setHeight('');
      setWidth('');
      setUnit('ft');
      setQuantity('1');
      setDescription('');
      setPublishImmediately(true);
      setUploadAlert({
        type: 'success',
        message: publishImmediately
          ? 'Photos uploaded and published to homepage.'
          : 'Photos saved as unpublished draft.',
      });
      await refreshAll();
    } catch (err) {
      setUploadAlert({ type: 'danger', message: extractErrorMessage(err, 'Upload failed.') });
    } finally {
      setUploading(false);
    }
  };

  const handleToggleRecordPublish = async (record) => {
    setGalleryAlert(null);
    setBusyRecordId(record.id);
    const action = record.published ? 'unpublish' : 'publish';
    try {
      await apiClient.patch(`${API_ENDPOINTS.RECORDS}/${record.id}/${action}`);
      await refreshAll();
    } catch (err) {
      setGalleryAlert({ type: 'danger', message: extractErrorMessage(err) });
    } finally {
      setBusyRecordId(null);
    }
  };

  const openEditModal = (record) => {
    setEditAlert(null);
    setEditingRecord(record);
    setEditTitle(record.title || '');
    setEditCategoryId(String(record.categoryId));
    setEditShowNewCategory(false);
    setEditNewCategoryName('');
    setEditHeight(record.height != null ? String(record.height) : '');
    setEditWidth(record.width != null ? String(record.width) : '');
    setEditUnit(record.unit || 'ft');
    setEditQuantity(record.quantity != null ? String(record.quantity) : '1');
    setEditDescription(record.description || '');
    setEditPublished(Boolean(record.published));
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingRecord) return;
    setEditAlert(null);
    setSavingEdit(true);
    try {
      const payload = {
        title: editTitle,
        categoryId: Number(editCategoryId),
        height: editHeight !== '' ? Number(editHeight) : null,
        width: editWidth !== '' ? Number(editWidth) : null,
        unit: editHeight !== '' || editWidth !== '' ? editUnit : null,
        quantity: editQuantity !== '' ? Number(editQuantity) : 1,
        description: editDescription,
        published: editPublished,
      };
      const res = await apiClient.put(`${API_ENDPOINTS.RECORDS}/${editingRecord.id}`, payload);
      setEditingRecord(res.data);
      await refreshAll();
      setEditingRecord(null);
    } catch (err) {
      setEditAlert({ type: 'danger', message: extractErrorMessage(err) });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddMorePhotos = async (e) => {
    if (!editingRecord) return;
    setEditAlert(null);
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    let totalBytes = 0;
    for (const file of files) {
      const err = validateFile(file);
      if (err) {
        setEditAlert({ type: 'danger', message: err });
        return;
      }
      totalBytes += file.size;
    }
    if (totalBytes > MAX_BATCH_SIZE_BYTES) {
      setEditAlert({ type: 'danger', message: 'Selected photos exceed the 50 MB batch limit.' });
      return;
    }

    const formData = new FormData();
    files.forEach((file) => formData.append('photos', file));
    try {
      const res = await apiClient.post(`${API_ENDPOINTS.RECORDS}/${editingRecord.id}/photos`, formData);
      setEditingRecord(res.data);
      setEditAlert({ type: 'success', message: 'Photos added to record.' });
      await refreshAll();
    } catch (err) {
      setEditAlert({ type: 'danger', message: extractErrorMessage(err) });
    }
  };

  const handleTogglePhotoPublish = async (photo) => {
    if (!editingRecord) return;
    setEditAlert(null);
    const action = photo.published ? 'unpublish' : 'publish';
    try {
      const res = await apiClient.patch(`${API_ENDPOINTS.RECORDS}/${editingRecord.id}/photos/${photo.id}/${action}`);
      setEditingRecord(res.data);
      await refreshAll();
    } catch (err) {
      setEditAlert({ type: 'danger', message: extractErrorMessage(err) });
    }
  };

  const handleRemoveExistingPhoto = async (photoId) => {
    if (!editingRecord) return;
    setEditAlert(null);
    try {
      const res = await apiClient.delete(`${API_ENDPOINTS.RECORDS}/${editingRecord.id}/photos/${photoId}`);
      setEditingRecord(res.data);
      await refreshAll();
    } catch (err) {
      setEditAlert({ type: 'danger', message: extractErrorMessage(err) });
    }
  };

  const handleDeleteRecord = async (record) => {
    const label = record.title || record.categoryName;
    const ok = window.confirm(
      `Delete "${label}" (Record #${record.id}, ${record.photoCount} photo(s))?`
    );
    if (!ok) return;
    setGalleryAlert(null);
    setBusyRecordId(record.id);
    try {
      await apiClient.delete(`${API_ENDPOINTS.RECORDS}/${record.id}`);
      await refreshAll();
    } catch (err) {
      setGalleryAlert({ type: 'danger', message: extractErrorMessage(err) });
    } finally {
      setBusyRecordId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="photo-manager-page">
        <PhotoManagerDashboardSkeleton />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="photo-manager-page">
        <div className="container">
          <div className="pm-card p-5 text-center mx-auto" style={{ maxWidth: '520px' }}>
            <h3 className="pm-title mb-2">Admin Login Required</h3>
            <p className="text-muted mb-4">
              Public visitors can view published photos on the Home page without logging in.
              Please sign in as an admin to upload, edit, publish, or delete photos.
            </p>
            <div className="d-flex justify-content-center gap-2">
              <Link to="/" className="btn btn-outline-secondary">
                View Public Gallery
              </Link>
              <Link to="/login" className="btn btn-primary px-4">
                Admin Login
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="photo-manager-page">
        <div className="container">
          <div className="pm-card p-5 text-center mx-auto" style={{ maxWidth: '520px' }}>
            <h3 className="pm-title mb-2">Admin Access Required</h3>
            <p className="text-muted mb-4">
              Only admins can manage, publish, or unpublish photos. You can browse all published photos on the Home page.
            </p>
            <Link to="/" className="btn btn-primary px-4">
              Back to Home Gallery
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const totalPhotosAll = categories.reduce((sum, c) => sum + Number(c.photoCount || 0), 0);
  const totalSelectedBytes = selectedFiles.reduce((sum, item) => sum + item.file.size, 0);

  return (
    <div className="photo-manager-page">
      <div className="container-fluid px-4 px-lg-5">
        <div className="row g-4 align-items-start">
          {/* Left: Admin Upload Panel */}
          <div className="col-12 col-lg-4">
            <div className="pm-card p-4">
              <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <h4 className="pm-title mb-0">Admin Photo Upload</h4>
                <small className="text-muted">JPG/PNG/WebP · 10MB/img</small>
              </div>

              {uploadAlert && (
                <div className={`alert alert-${uploadAlert.type} py-2`} role="alert">
                  {uploadAlert.message}
                </div>
              )}

              <form onSubmit={handleUploadSubmit} className="d-flex flex-column gap-3">
                <div
                  className={`pm-dropzone ${dragOver ? 'dragover' : ''}`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    addFiles(e.dataTransfer.files);
                  }}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    className="d-none"
                    onChange={(e) => {
                      addFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={replaceInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    className="d-none"
                    onChange={(e) => {
                      replaceFileAt(replaceIndexRef.current, e.target.files?.[0]);
                      replaceIndexRef.current = null;
                      e.target.value = '';
                    }}
                  />
                  <div className="fw-semibold text-dark">Drag &amp; drop photos here</div>
                  <div className="small text-muted my-1">or</div>
                  <button
                    type="button"
                    className="btn btn-outline-primary btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                  >
                    Select Photos
                  </button>
                </div>

                {selectedFiles.length > 0 && (
                  <div>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className="small fw-semibold">
                        {selectedFiles.length} photo(s) · {formatBytes(totalSelectedBytes)}
                      </span>
                      <button
                        type="button"
                        className="btn btn-link btn-sm p-0 text-danger text-decoration-none"
                        onClick={clearSelection}
                      >
                        Clear all
                      </button>
                    </div>
                    <div className="pm-preview-grid">
                      {selectedFiles.map((item, idx) => (
                        <div className="pm-preview-item" key={`${item.file.name}-${idx}`}>
                          <img src={item.previewUrl} alt={item.file.name} />
                          <div className="pm-preview-name" title={item.file.name}>
                            {item.file.name} ({formatBytes(item.file.size)})
                          </div>
                          <div className="btn-group btn-group-sm w-100">
                            <button
                              type="button"
                              className="btn btn-light border-top"
                              onClick={() => {
                                replaceIndexRef.current = idx;
                                replaceInputRef.current?.click();
                              }}
                            >
                              Replace
                            </button>
                            <button
                              type="button"
                              className="btn btn-light text-danger border-top"
                              onClick={() => removeFileAt(idx)}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="form-label fw-semibold">Title</label>
                  <input
                    type="text"
                    maxLength={150}
                    className="form-control"
                    placeholder="e.g. Heavy Duty Sliding Steel Window"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <label className="form-label mb-0 fw-semibold">Category</label>
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 text-decoration-none"
                      onClick={() => setShowNewCategory((prev) => !prev)}
                    >
                      + New Category
                    </button>
                  </div>
                  <select
                    className="form-select"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    required
                  >
                    <option value="">Select category...</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({cat.photoCount})
                      </option>
                    ))}
                  </select>

                  {showNewCategory && (
                    <div className="input-group input-group-sm mt-2">
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Enter new category name"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-outline-primary"
                        onClick={() =>
                          handleCreateCategory(
                            newCategoryName,
                            (newId) => {
                              setCategoryId(newId);
                              setNewCategoryName('');
                              setShowNewCategory(false);
                            },
                            setUploadAlert
                          )
                        }
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="form-label fw-semibold">Description</label>
                  <textarea
                    rows="2"
                    className="form-control"
                    placeholder="Notes about finish, material, or project details..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>

                <div className="row g-2">
                  <div className="col-6">
                    <label className="form-label fw-semibold">
                      Height <span className="text-muted fw-normal">(opt)</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      className="form-control"
                      placeholder="e.g. 3.5"
                      value={height}
                      onChange={(e) => setHeight(e.target.value)}
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label fw-semibold">
                      Width <span className="text-muted fw-normal">(opt)</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      className="form-control"
                      placeholder="e.g. 5.25"
                      value={width}
                      onChange={(e) => setWidth(e.target.value)}
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label fw-semibold">Unit</label>
                    <select
                      className="form-select"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                    >
                      {UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label fw-semibold">Quantity</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      className="form-control"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-check">
                  <input
                    id="publish-immediately"
                    type="checkbox"
                    className="form-check-input"
                    checked={publishImmediately}
                    onChange={(e) => setPublishImmediately(e.target.checked)}
                  />
                  <label htmlFor="publish-immediately" className="form-check-label fw-semibold">
                    Publish immediately on public homepage
                  </label>
                </div>

                <button type="submit" className="btn btn-primary w-100" disabled={uploading}>
                  {uploading ? 'Uploading...' : 'Save Photos & Record'}
                </button>
              </form>
            </div>
          </div>

          {/* Right: Admin Gallery Management */}
          <div className="col-12 col-lg-8 d-flex flex-column gap-3">
            <div className="pm-card p-4">
              <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <div>
                  <h4 className="pm-title mb-0">Manage Gallery Photos</h4>
                  <small className="text-muted">
                    Only published items appear on the public homepage.
                  </small>
                </div>
                <span className="small text-muted">
                  {records.length} record(s) · {records.reduce((s, r) => s + r.photoCount, 0)} photo(s)
                </span>
              </div>

              {loadingCategories ? (
                <PhotoManagerCategoryChipsSkeleton count={6} />
              ) : (
                <div className="d-flex flex-wrap gap-2 mb-3">
                  <button
                    type="button"
                    className={`pm-category-chip ${selectedCategoryId === '' ? 'active' : ''}`}
                    onClick={() => setSelectedCategoryId('')}
                  >
                    All Categories <span className="pm-chip-count">{totalPhotosAll}</span>
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className={`pm-category-chip ${String(selectedCategoryId) === String(cat.id) ? 'active' : ''}`}
                      onClick={() => setSelectedCategoryId(String(cat.id))}
                    >
                      {cat.name} <span className="pm-chip-count">{cat.photoCount}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="row g-2">
                <div className="col-12 col-md-5">
                  <input
                    type="search"
                    className="form-control"
                    placeholder="Search title, category, description..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <div className="col-6 col-md-3">
                  <select
                    className="form-select"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="all">All Statuses</option>
                    <option value="published">Published Only</option>
                    <option value="unpublished">Unpublished Only</option>
                  </select>
                </div>
                <div className="col-6 col-md-2">
                  <select
                    className="form-select"
                    value={selectedCategoryId}
                    onChange={(e) => setSelectedCategoryId(e.target.value)}
                  >
                    <option value="">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({cat.photoCount})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-12 col-md-2">
                  <button
                    type="button"
                    className="btn btn-outline-secondary w-100"
                    onClick={() => {
                      setSelectedCategoryId('');
                      setStatusFilter('all');
                      setSearchQuery('');
                    }}
                  >
                    Reset
                  </button>
                </div>
              </div>
            </div>

            {galleryAlert && (
              <div className={`alert alert-${galleryAlert.type} py-2`} role="alert">
                {galleryAlert.message}
              </div>
            )}

            {loadingRecords ? (
              <PhotoManagerRecordsSkeleton count={3} />
            ) : recordsError ? (
              <div className="pm-card p-4 text-center" role="alert">
                <h6 className="fw-bold text-danger mb-2">Unable to load records</h6>
                <p className="text-muted small mb-3">{recordsError}</p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm px-3"
                  onClick={() => {
                    setLoadingRecords(true);
                    setRecordsError('');
                    refreshAll();
                  }}
                >
                  Retry
                </button>
              </div>
            ) : records.length === 0 ? (
              <div className="pm-card p-5 text-center text-muted">
                No records found for the selected filter.
              </div>
            ) : (
              records.map((record) => (
                <div className="pm-card p-4" key={record.id}>
                  <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-2">
                    <div>
                      <h5 className="mb-1 fw-bold text-dark">
                        {record.title || record.categoryName}
                      </h5>
                      <div className="d-flex flex-wrap gap-2 align-items-center">
                        <span
                          className={`badge ${
                            record.published ? 'bg-success' : 'bg-warning text-dark'
                          }`}
                        >
                          {record.published ? 'Published' : 'Unpublished'}
                        </span>
                        <span className="badge bg-primary">{record.categoryName}</span>
                        {record.height != null && record.width != null && (
                          <span className="badge bg-light text-dark border">
                            {record.height} &times; {record.width} {record.unit || ''}
                          </span>
                        )}
                        <span className="badge bg-light text-dark border">
                          Qty: {record.quantity ?? 1}
                        </span>
                        <span className="badge bg-light text-dark border">
                          {record.photoCount} photo(s)
                        </span>
                      </div>
                    </div>
                    <div className="d-flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyRecordId === record.id}
                        className={`btn btn-sm ${
                          record.published ? 'btn-outline-warning' : 'btn-outline-success'
                        }`}
                        onClick={() => handleToggleRecordPublish(record)}
                      >
                        {record.published ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        disabled={busyRecordId === record.id}
                        className="btn btn-outline-primary btn-sm"
                        onClick={() => openEditModal(record)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busyRecordId === record.id}
                        className="btn btn-outline-danger btn-sm"
                        onClick={() => handleDeleteRecord(record)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {record.description && (
                    <p className="text-secondary mb-3">{record.description}</p>
                  )}

                  {record.photos.length === 0 ? (
                    <p className="small text-muted mb-2">No photos attached. Click Edit to upload photos.</p>
                  ) : (
                    <div className="pm-record-photos mb-2">
                      {record.photos.map((photo, idx) => (
                        <button
                          key={photo.id}
                          type="button"
                          className="pm-thumb-btn position-relative"
                          onClick={() =>
                            setLightbox({
                              photos: record.photos,
                              index: idx,
                              title: `${record.title || record.categoryName} (${record.categoryName})`,
                            })
                          }
                        >
                          <CachedLazyImage
                            src={resolveApiUrl(photo.imageUrl)}
                            alt={photo.originalFilename}
                            useCache={false}
                            style={{ opacity: photo.published ? 1 : 0.45 }}
                          />
                          {!photo.published && (
                            <span
                              className="badge bg-warning text-dark position-absolute top-0 start-0 m-1"
                              style={{ fontSize: '10px' }}
                            >
                              Hidden
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="d-flex justify-content-between small text-muted flex-wrap gap-2">
                    <span>Record #{record.id}</span>
                    <span>Updated {new Date(record.updatedAt).toLocaleString()}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      {editingRecord && (
        <div className="pm-modal-backdrop" onClick={() => setEditingRecord(null)}>
          <div className="pm-card p-4 pm-edit-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="pm-title mb-0">Edit Record #{editingRecord.id}</h5>
              <button
                type="button"
                className="btn-close"
                aria-label="Close"
                onClick={() => setEditingRecord(null)}
              />
            </div>

            {editAlert && (
              <div className={`alert alert-${editAlert.type} py-2`} role="alert">
                {editAlert.message}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="d-flex flex-column gap-3">
              <div>
                <label className="form-label fw-semibold">Title</label>
                <input
                  type="text"
                  maxLength={150}
                  className="form-control"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                />
              </div>

              <div>
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <label className="form-label mb-0 fw-semibold">Category</label>
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 text-decoration-none"
                    onClick={() => setEditShowNewCategory((prev) => !prev)}
                  >
                    + New Category
                  </button>
                </div>
                <select
                  className="form-select"
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  required
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                {editShowNewCategory && (
                  <div className="input-group input-group-sm mt-2">
                    <input
                      type="text"
                      className="form-control"
                      placeholder="New category name"
                      value={editNewCategoryName}
                      onChange={(e) => setEditNewCategoryName(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-outline-primary"
                      onClick={() =>
                        handleCreateCategory(
                          editNewCategoryName,
                          (newId) => {
                            setEditCategoryId(newId);
                            setEditNewCategoryName('');
                            setEditShowNewCategory(false);
                          },
                          setEditAlert
                        )
                      }
                    >
                      Add
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="form-label fw-semibold">Description</label>
                <textarea
                  rows="2"
                  className="form-control"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                />
              </div>

              <div className="row g-2">
                <div className="col-6">
                  <label className="form-label fw-semibold">Height</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="form-control"
                    value={editHeight}
                    onChange={(e) => setEditHeight(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className="form-label fw-semibold">Width</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="form-control"
                    value={editWidth}
                    onChange={(e) => setEditWidth(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className="form-label fw-semibold">Unit</label>
                  <select
                    className="form-select"
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-6">
                  <label className="form-label fw-semibold">Quantity</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    className="form-control"
                    value={editQuantity}
                    onChange={(e) => setEditQuantity(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-check">
                <input
                  id="edit-published-check"
                  type="checkbox"
                  className="form-check-input"
                  checked={editPublished}
                  onChange={(e) => setEditPublished(e.target.checked)}
                />
                <label htmlFor="edit-published-check" className="form-check-label fw-semibold">
                  Published on public homepage
                </label>
              </div>

              <div className="d-flex justify-content-end gap-2">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingRecord(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>

            <hr className="my-3" />

            <div className="d-flex justify-content-between align-items-center mb-2">
              <h6 className="mb-0 fw-bold">Manage Individual Photos</h6>
              <label className="btn btn-outline-primary btn-sm mb-0" style={{ cursor: 'pointer' }}>
                + Add More Photos
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  className="d-none"
                  onChange={handleAddMorePhotos}
                />
              </label>
            </div>

            {editingRecord.photos.length === 0 ? (
              <p className="small text-muted mb-0">No photos in this record.</p>
            ) : (
              <div className="pm-preview-grid">
                {editingRecord.photos.map((photo) => (
                  <div className="pm-preview-item" key={photo.id}>
                    <img
                      src={resolveApiUrl(photo.imageUrl)}
                      alt={photo.originalFilename}
                      style={{ opacity: photo.published ? 1 : 0.45 }}
                    />
                    <div className="pm-preview-name" title={photo.originalFilename}>
                      {photo.originalFilename}
                    </div>
                    <div className="btn-group btn-group-sm w-100">
                      <button
                        type="button"
                        className={`btn btn-light border-top ${
                          photo.published ? 'text-warning' : 'text-success'
                        }`}
                        onClick={() => handleTogglePhotoPublish(photo)}
                      >
                        {photo.published ? 'Hide' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-light text-danger border-top"
                        onClick={() => handleRemoveExistingPhoto(photo.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full-size Lightbox */}
      {lightbox && (
        <div className="pm-modal-backdrop" onClick={() => setLightbox(null)}>
          <div className="pm-lightbox-dialog" onClick={(e) => e.stopPropagation()}>
            <img
              src={resolveApiUrl(lightbox.photos[lightbox.index].imageUrl)}
              alt={lightbox.photos[lightbox.index].originalFilename}
            />
            <div className="text-white small text-center">
              {lightbox.title} · {lightbox.photos[lightbox.index].originalFilename} ({lightbox.index + 1}/
              {lightbox.photos.length})
            </div>
            <div className="d-flex gap-2">
              {lightbox.photos.length > 1 && (
                <>
                  <button
                    type="button"
                    className="btn btn-light btn-sm"
                    onClick={() =>
                      setLightbox((prev) => ({
                        ...prev,
                        index: (prev.index - 1 + prev.photos.length) % prev.photos.length,
                      }))
                    }
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    className="btn btn-light btn-sm"
                    onClick={() =>
                      setLightbox((prev) => ({
                        ...prev,
                        index: (prev.index + 1) % prev.photos.length,
                      }))
                    }
                  >
                    Next
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setLightbox(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default PhotoManager;
