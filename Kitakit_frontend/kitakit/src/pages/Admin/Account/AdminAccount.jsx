import {
  useState,
  useRef,
  useEffect,
  useId,
} from "react";

import {
  ArrowLeft,
  Camera,
  UserRound,
  Mail,
  ShieldCheck,
  LockKeyhole,
  Check,
  Info,
  AlertCircle,
  Trash2,
} from "lucide-react";

import "./AdminAccount.css";

// ============================================================
// PROFILE CONFIGURATION
// ============================================================

import { DEFAULT_PROFILE } from "../Data/adminData";
import { getInitials } from "../Utils/adminUtils";

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const MAX_IMAGE_SIZE = 2 * 1024 * 1024;

// ============================================================
// PROFILE UTILITIES
// ============================================================

function normalizeAccount(account) {
  return {
    ...DEFAULT_PROFILE,
    ...account,
  };
}

// ============================================================
// PROFILE AVATAR
// ============================================================

function ProfileAvatar({
  name,
  avatar,
  onChangePhoto,
}) {
  return (
    <div className="adm-account-avatar-wrap">

      <div className="adm-account-avatar">

        {avatar ? (
          <img
            src={avatar}
            alt="Administrator profile"
          />
        ) : (
          <span aria-hidden="true">
            {getInitials(name, "AD")}
          </span>
        )}

      </div>

      <button
        type="button"
        className="adm-account-camera"
        aria-label="Change profile photo"
        title="Change profile photo"
        onClick={onChangePhoto}
      >
        <Camera
          size={15}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

    </div>
  );
}

// ============================================================
// PROFILE OVERVIEW
// ============================================================

function ProfileOverview({
  account,
  form,
  onChangePhoto,
  onRemovePhoto,
}) {
  return (
    <section
      className="adm-account-card adm-account-overview-card"
      aria-label="Account overview"
    >

      <div className="adm-account-overview">

        <ProfileAvatar
          name={form.name}
          avatar={form.avatar}
          onChangePhoto={onChangePhoto}
        />

        <div className="adm-account-identity">

          <h2>
            {account.name || "Administrator"}
          </h2>

          <p title={account.email}>
            {account.email}
          </p>

          <span className="adm-account-role">

            <ShieldCheck
              size={14}
              strokeWidth={1.75}
              aria-hidden="true"
            />

            Platform administrator

          </span>

        </div>

        <div className="adm-account-photo-actions">

          <button
            type="button"
            className="adm-account-secondary"
            onClick={onChangePhoto}
          >
            <Camera
              size={15}
              strokeWidth={1.75}
              aria-hidden="true"
            />

            Change photo
          </button>

          {form.avatar && (
            <button
              type="button"
              className="adm-account-remove-photo"
              aria-label="Remove profile photo"
              title="Remove profile photo"
              onClick={onRemovePhoto}
            >
              <Trash2
                size={15}
                strokeWidth={1.75}
              />
            </button>
          )}

        </div>

      </div>

      {/* ACCOUNT METADATA */}

      <div className="adm-account-metadata">

        <div className="adm-account-meta-item">

          <span className="adm-account-meta-label">
            Account type
          </span>

          <strong>
            {account.role}
          </strong>

        </div>

        <div className="adm-account-meta-item">

          <span className="adm-account-meta-label">
            Access level
          </span>

          <strong>

            <LockKeyhole
              size={13}
              strokeWidth={1.75}
              aria-hidden="true"
            />

            Administrator

          </strong>

        </div>

      </div>

    </section>
  );
}

// ============================================================
// REUSABLE PROFILE FIELD
// ============================================================

function ProfileField({
  label,
  name,
  type = "text",
  value,
  icon: Icon,
  onChange,
  autoComplete,
  maxLength,
}) {
  const inputId = useId();

  return (
    <div className="adm-account-field">

      <label htmlFor={inputId}>
        {label}
      </label>

      <div className="adm-account-input">

        <Icon
          size={16}
          strokeWidth={1.7}
          aria-hidden="true"
        />

        <input
          id={inputId}
          name={name}
          type={type}
          value={value}
          autoComplete={autoComplete}
          maxLength={maxLength}
          onChange={onChange}
          required
        />

      </div>

    </div>
  );
}

// ============================================================
// MAIN PROFILE PAGE
// ============================================================

export default function AdminAccount({
  admin,
  account,
  onUpdateAccount,
}) {
  const currentAccount = normalizeAccount(account);

  const [form, setForm] = useState(() =>
    normalizeAccount(account)
  );

  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isReadingPhoto, setIsReadingPhoto] =
    useState(false);

  const fileInputRef = useRef(null);
  const fileReaderRef = useRef(null);

  // ==========================================================
  // DERIVED STATE
  // ==========================================================

  const hasChanges =
    form.name !== currentAccount.name ||
    form.email !== currentAccount.email ||
    form.avatar !== currentAccount.avatar;

  // ==========================================================
  // SUCCESS FEEDBACK
  // ==========================================================

  useEffect(() => {
    if (!saved) return;

    const timeout = window.setTimeout(() => {
      setSaved(false);
    }, 3500);

    return () => window.clearTimeout(timeout);
  }, [saved]);

  // ==========================================================
  // CLEAN UP IMAGE READER
  // ==========================================================

  useEffect(() => {
    return () => {
      const reader = fileReaderRef.current;

      if (reader?.readyState === FileReader.LOADING) {
        reader.onload = null;
        reader.onerror = null;
        reader.onabort = null;

        reader.abort();
      }
    };
  }, []);

  // ==========================================================
  // FIELD CHANGES
  // ==========================================================

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setError("");
    setSaved(false);
  }

  // ==========================================================
  // OPEN PHOTO PICKER
  // ==========================================================

  function openPhotoPicker() {
    if (isSaving || isReadingPhoto) return;

    fileInputRef.current?.click();
  }

  // ==========================================================
  // PROFILE PHOTO UPLOAD
  // ==========================================================

  function handlePhotoChange(event) {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!file) return;

    setError("");
    setSaved(false);

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError(
        "Please select a JPG, PNG, or WebP image."
      );

      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setError(
        "Your profile photo must not exceed 2 MB."
      );

      return;
    }

    const reader = new FileReader();

    fileReaderRef.current = reader;

    setIsReadingPhoto(true);

    reader.onload = () => {
      setForm((previous) => ({
        ...previous,
        avatar: reader.result,
      }));

      setIsReadingPhoto(false);
    };

    reader.onerror = () => {
      setError(
        "Unable to read the selected profile photo."
      );

      setIsReadingPhoto(false);
    };

    reader.onabort = () => {
      setIsReadingPhoto(false);
    };

    reader.readAsDataURL(file);
  }

  // ==========================================================
  // REMOVE PROFILE PHOTO
  // ==========================================================

  function handleRemovePhoto() {
    if (isSaving || isReadingPhoto) return;

    setForm((previous) => ({
      ...previous,
      avatar: null,
    }));

    setError("");
    setSaved(false);
  }

  // ==========================================================
  // RESET UNSAVED CHANGES
  // ==========================================================

  function handleCancel() {
    if (isSaving || isReadingPhoto) return;

    setForm({
      ...currentAccount,
    });

    setError("");
    setSaved(false);
  }

  // ==========================================================
  // RETURN TO DASHBOARD
  // ==========================================================

  function handleBack() {
    if (isSaving || isReadingPhoto) return;

    if (hasChanges) {
      const confirmed = window.confirm(
        "You have unsaved changes. Leave this page?"
      );

      if (!confirmed) return;
    }

    if (typeof admin?.navigateTo === "function") {
      admin.navigateTo("overview");
    } else {
      admin?.setSection?.("overview");
    }
  }

  // ==========================================================
  // SAVE PROFILE
  // ==========================================================

  async function handleSave(event) {
    event.preventDefault();

    if (isSaving || isReadingPhoto || !hasChanges) {
      return;
    }

    const name = form.name.trim();
    const email = form.email.trim();

    if (!name) {
      setError("Please enter your full name.");
      return;
    }

    if (!email) {
      setError("Please enter your email address.");
      return;
    }

    if (typeof onUpdateAccount !== "function") {
      setError(
        "Profile updates are not connected."
      );

      return;
    }

    const updatedAccount = {
      name,
      email,
      avatar: form.avatar,
    };

    try {
      setIsSaving(true);
      setError("");
      setSaved(false);

      /*
       * BACKEND INTEGRATION POINT
       *
       * This callback currently updates the account
       * state maintained by AdminLayout.jsx.
       *
       * Replace it with the authenticated profile
       * update API when the backend is connected.
       */

      await onUpdateAccount(updatedAccount);

      setForm((previous) => ({
        ...previous,
        ...updatedAccount,
      }));

      setSaved(true);

    } catch (error) {
      console.error(
        "Profile update failed:",
        error
      );

      setError(
        "Unable to update your profile. Please try again."
      );

    } finally {
      setIsSaving(false);
    }
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <section className="adm-account-page">

      {/* PAGE HEADER */}

      <header className="adm-account-heading">

        <div className="adm-account-heading-content">

          <h1>My profile</h1>

          <p>
            Manage your personal information and
            account details.
          </p>

        </div>

        <button
          type="button"
          className="adm-account-back"
          onClick={handleBack}
          disabled={isSaving || isReadingPhoto}
        >
          <ArrowLeft
            size={16}
            strokeWidth={1.7}
            aria-hidden="true"
          />

          <span>Back to dashboard</span>

        </button>

      </header>

      {/* MAIN ACCOUNT CONTENT */}

      <div className="adm-account-content">

        {/* PROFILE OVERVIEW */}

        <ProfileOverview
          account={currentAccount}
          form={form}
          onChangePhoto={openPhotoPicker}
          onRemovePhoto={handleRemovePhoto}
        />

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={handlePhotoChange}
        />

        {/* PERSONAL INFORMATION */}

        <form
          className="adm-account-card adm-account-form-card"
          onSubmit={handleSave}
          aria-busy={isSaving || isReadingPhoto}
        >

          <header className="adm-account-card-header">

            <div>

              <h2>Personal information</h2>

              <p>
                Your basic account and contact
                information.
              </p>

            </div>

            <UserRound
              size={21}
              strokeWidth={1.6}
              aria-hidden="true"
            />

          </header>

          {/* EDITABLE FIELDS */}

          <div className="adm-account-body">

            <fieldset
              className="adm-account-fields"
              disabled={isSaving || isReadingPhoto}
            >

              <ProfileField
                label="Full name"
                name="name"
                value={form.name}
                icon={UserRound}
                autoComplete="name"
                maxLength={100}
                onChange={handleChange}
              />

              <ProfileField
                label="Email address"
                name="email"
                type="email"
                value={form.email}
                icon={Mail}
                autoComplete="email"
                maxLength={254}
                onChange={handleChange}
              />

            </fieldset>

            {/* PROFILE PHOTO INFORMATION */}

            <div className="adm-account-helper">

              <Info
                size={15}
                strokeWidth={1.7}
                aria-hidden="true"
              />

              <p>
                Profile photos support JPG, PNG,
                and WebP formats up to 2 MB.
              </p>

            </div>

            {/* ERROR FEEDBACK */}

            {error && (
              <div
                className="adm-account-error"
                role="alert"
              >

                <AlertCircle
                  size={16}
                  strokeWidth={1.7}
                  aria-hidden="true"
                />

                <span>{error}</span>

              </div>
            )}

          </div>

          {/* FORM FOOTER */}

          <footer className="adm-account-footer">

            <div
              className="adm-account-feedback"
              role="status"
              aria-live="polite"
            >

              {isReadingPhoto ? (
                <span className="adm-account-saving">
                  Preparing profile photo...
                </span>
              ) : saved ? (
                <span className="adm-account-success">

                  <Check
                    size={16}
                    strokeWidth={2}
                  />

                  Profile updated successfully.

                </span>
              ) : hasChanges ? (
                <span className="adm-account-unsaved">

                  <span
                    className="adm-account-unsaved-dot"
                    aria-hidden="true"
                  />

                  Unsaved changes

                </span>
              ) : (
                <span className="adm-account-synced">

                  <Check
                    size={15}
                    strokeWidth={1.75}
                  />

                  All changes saved

                </span>
              )}

            </div>

            <div className="adm-account-form-actions">

              <button
                type="button"
                className="adm-account-secondary"
                disabled={
                  !hasChanges ||
                  isSaving ||
                  isReadingPhoto
                }
                onClick={handleCancel}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="adm-account-primary"
                disabled={
                  !hasChanges ||
                  isSaving ||
                  isReadingPhoto
                }
              >
                {isSaving ? (
                  <>
                    <span
                      className="adm-account-spinner"
                      aria-hidden="true"
                    />

                    Saving...
                  </>
                ) : (
                  "Save changes"
                )}

              </button>

            </div>

          </footer>

        </form>

        {/* ACCOUNT PERMISSION NOTE */}

        <div className="adm-account-permission-note">

          <ShieldCheck
            size={17}
            strokeWidth={1.7}
            aria-hidden="true"
          />

          <p>
            Your administrator role and access
            permissions are managed by the platform
            and cannot be modified from this page.
          </p>

        </div>

      </div>

    </section>
  );
}