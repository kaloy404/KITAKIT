import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Link,
  useNavigate,
  useOutletContext,
   useSearchParams,
} from "react-router-dom";

import {
  useWorkspace,
  refreshWorkspace,
} from "../../../../features/attendance/attendanceStore";

import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  CalendarDays,
  ImagePlus,
  Upload,
  X,
  Plus,
  Trash2,
  Ticket,
  Wallet,
  Clock3,
  QrCode,
  Type,
  Save,
  LoaderCircle,
  CircleAlert,
  CheckCircle2,
  FileText,
  Eye,
} from "lucide-react";

import "./CreateEvent.css";



// ============================================================
// CONFIGURATION
// ============================================================

const STEPS = [
  {
    id: "details",
    title: "Event details",
    description: "General information",
  },
  {
    id: "registration",
    title: "Registration",
    description: "Capacity and participant fields",
  },
  {
    id: "payment",
    title: "Payment",
    description: "Fees and payment instructions",
  },
  {
    id: "schedule",
    title: "Schedule",
    description: "Program and check-in",
  },
  {
    id: "pass",
    title: "Digital event pass",
    description: "Template and field positioning",
  },
  {
    id: "review",
    title: "Review & publish",
    description: "Final event configuration",
  },
];

const CATEGORIES = [
  "Technology Conference",
  "Educational Event",
  "Creative Workshop",
  "Corporate Event",
  "Networking Event",
  "Seminar",
  "Training",
  "Convention",
  "Concert",
  "Festival",
  "Sports Event",
  "Community Event",
  "Other",
];

const INITIAL_FIELDS = [
  {
    id: "full_name",
    label: "Full name",
    type: "text",
    enabled: true,
    required: true,
    locked: true,
  },
  {
    id: "email",
    label: "Email address",
    type: "email",
    enabled: true,
    required: true,
    locked: true,
  },
  {
    id: "contact_number",
    label: "Contact number",
    type: "tel",
    enabled: true,
    required: false,
  },
  {
    id: "organization",
    label: "Organization / School",
    type: "text",
    enabled: true,
    required: false,
  },
  {
    id: "position",
    label: "Position / Designation",
    type: "text",
    enabled: false,
    required: false,
  },
];

function joinDateTime(date = "", time = "") {
  return date || time ? `${date}T${time}` : "";
}

function isCompleteDateTime(value = "") {
  return (
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value) &&
    Number.isFinite(new Date(value).getTime())
  );
}

function followEventDate(value = "", oldDate, newDate) {
  const [date = "", time = ""] = value.split("T");

  // Fill blank dates or dates still following the event.
  // Preserve a date the organizer changed to something different.
  if (!date || date === oldDate) {
    return joinDateTime(newDate, time);
  }

  return value;
}

function updateEventDates(previous, key, value) {
  const next = {
    ...previous,
    [key]: value,
  };

  if (key !== "startDate" && key !== "endDate") {
    return next;
  }

  if (
    key === "startDate" &&
    (!previous.endDate ||
      previous.endDate === previous.startDate)
  ) {
    next.endDate = next.startDate;
  }

  for (const field of [
    "registrationDeadline",
    "checkInStart",
  ]) {
    next[field] = followEventDate(
      previous[field],
      previous.startDate,
      next.startDate
    );
  }

  next.checkInEnd = followEventDate(
    previous.checkInEnd,
    previous.endDate,
    next.endDate
  );

  next.sessions = previous.sessions.map((session) => ({
    ...session,
    start: followEventDate(
      session.start,
      previous.startDate,
      next.startDate
    ),
    end: followEventDate(
      session.end,
      previous.endDate,
      next.endDate
    ),
  }));

  return next;
}

function createInitialForm() {
  return {
    name: "",
    category: "",
    customCategory: "",
    description: "",
    venue: "",

    startDate: "",
    endDate: "",
    startTime: "",
    endTime: "",

    poster: "",

    type: "Free",
    capacity: "",
    registrationDeadline: "",

    fields: INITIAL_FIELDS.map((field) => ({
      ...field,
    })),

    paymentAmount: "",
    paymentMethod: "",
    accountName: "",
    accountNumber: "",
    paymentInstructions: "",
    requirePaymentProof: true,

    sessions: [],

    checkInStart: "",
    checkInEnd: "",

    passLabel: "Event Pass",
    passTemplate: "",

    namePosition: {
      x: 50,
      y: 42,
      size: 5,
    },

    qrPosition: {
      x: 50,
      y: 72,
      size: 27,
    },
  };
}


// ============================================================
// UTILITIES
// ============================================================

function createId() {
  return globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatDate(value) {
  if (!value) return "Not configured";

  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T00:00:00`
      : value
  );

  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  return date.toLocaleDateString("en-PH", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatMoney(value) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
  }).format(Number(value) || 0);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}


// ============================================================
// FORM VALIDATION
// ============================================================

function validateStep(step, form) {
  const errors = {};

  const eventStart =
    `${form.startDate}T${form.startTime}`;

  const eventEnd =
    `${form.endDate}T${form.endTime}`;

  switch (step) {
    case "details": {
      if (!form.name.trim()) {
        errors.name = "Enter your event name.";
      }

      if (!form.category) {
        errors.category = "Select an event category.";
      }

      if (
        form.category === "Other" &&
        !form.customCategory.trim()
      ) {
        errors.customCategory =
          "Enter your event category.";
      }

      if (!form.description.trim()) {
        errors.description =
          "Provide a description of your event.";
      }

      if (!form.venue.trim()) {
        errors.venue = "Enter the event venue.";
      }

      if (!form.startDate) {
        errors.startDate = "Select a start date.";
      }

      if (!form.endDate) {
        errors.endDate = "Select an end date.";
      }

      if (!form.startTime) {
        errors.startTime = "Select a starting time.";
      }

      if (!form.endTime) {
        errors.endTime = "Select an ending time.";
      }

      if (
        form.startDate &&
        form.endDate &&
        form.startTime &&
        form.endTime &&
        eventEnd <= eventStart
      ) {
        errors.endDate =
          "The event must end after its starting date and time.";
      }

      break;
    }

    case "registration": {
      const capacity = Number(form.capacity);

      if (
        !Number.isInteger(capacity) ||
        capacity < 1
      ) {
        errors.capacity =
          "Enter a valid participant capacity.";
      }

      if (!isCompleteDateTime(form.registrationDeadline)) {
        errors.registrationDeadline =
          "Set the registration deadline.";
      } else if (
        form.startDate &&
        form.startTime &&
        form.registrationDeadline > eventStart
      ) {
        errors.registrationDeadline =
          "Registration must close before or at the event start.";
      }

      const enabledFields = form.fields.filter(
        (field) => field.enabled
      );

      const labels = enabledFields.map(
        (field) => field.label.trim().toLowerCase()
      );

      if (
        labels.some((label) => !label) ||
        new Set(labels).size !== labels.length
      ) {
        errors.fields =
          "Registration fields must have unique, non-empty labels.";
      }

      break;
    }

    case "payment": {
      if (form.type !== "Paid") break;

      const amount = Number(form.paymentAmount);

      if (!Number.isFinite(amount) || amount <= 0) {
        errors.paymentAmount =
          "Enter a valid registration fee.";
      }

      if (!form.paymentMethod) {
        errors.paymentMethod =
          "Select a payment method.";
      }

      if (!form.accountName.trim()) {
        errors.accountName =
          "Enter the payment recipient's name.";
      }

      if (!form.accountNumber.trim()) {
        errors.accountNumber =
          "Enter the payment account details.";
      }

      if (!form.paymentInstructions.trim()) {
        errors.paymentInstructions =
          "Provide payment instructions.";
      }

      break;
    }

    case "schedule": {
      if (!form.sessions.length) {
        errors.sessions =
          "Add at least one program session.";
      } else {
        const invalidSession = form.sessions.some(
  (session) =>
    !session.name.trim() ||
    !isCompleteDateTime(session.start) ||
    !isCompleteDateTime(session.end) ||
    new Date(session.end) <= new Date(session.start) ||
    new Date(session.start) < new Date(eventStart) ||
    new Date(session.end) > new Date(eventEnd)
);

        if (invalidSession) {
          errors.sessions =
            "Complete each session and keep its times within the event period.";
        }
      }

      if (!isCompleteDateTime(form.checkInStart)) {
        errors.checkInStart =
          "Set the check-in opening time.";
      }

      if (!isCompleteDateTime(form.checkInEnd)) {
        errors.checkInEnd =
          "Set the check-in closing time.";
      }

      if (
        form.checkInStart &&
        form.checkInEnd &&
        form.checkInEnd <= form.checkInStart
      ) {
        errors.checkInEnd =
          "Check-in must close after it opens.";
      } else if (
        form.checkInEnd &&
        form.checkInEnd > eventEnd
      ) {
        errors.checkInEnd =
          "Check-in cannot close after the event ends.";
      }

      break;
    }

    case "pass": {
      if (!form.passLabel.trim()) {
        errors.passLabel = "Enter a pass label.";
      }

      if (!form.passTemplate) {
        errors.passTemplate =
          "Upload your digital event pass template.";
      }

      break;
    }

    default:
      break;
  }

  return errors;
}


// ============================================================
// REUSABLE FORM ELEMENTS
// ============================================================

function Field({
  label,
  required = false,
  hint,
  error,
  children,
}) {
  return (
    <div className={`ce-field ${error ? "has-error" : ""}`}>

      <div className="ce-field-label">
        <span>{label}</span>
        {required && <i>*</i>}
      </div>

      {children}

      {error ? (
        <small className="ce-field-error" role="alert">
          {error}
        </small>
      ) : hint ? (
        <small className="ce-field-hint">
          {hint}
        </small>
      ) : null}

    </div>
  );
}

function TextField({
  label,
  error,
  hint,
  required,
  ...props
}) {
  if (props.type === "datetime-local") {
    const {
      type,
      value = "",
      onChange,
      ...inputProps
    } = props;

    const [date = "", time = ""] = value.split("T");

    function change(dateValue, timeValue) {
      onChange?.({
        target: {
          name: props.name,
          value: joinDateTime(dateValue, timeValue),
        },
      });
    }

    return (
      <Field
        label={label}
        error={error}
        hint={hint}
        required={required}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
            gap: 12,
          }}
        >
          <input
            {...inputProps}
            type="date"
            value={date}
            aria-label={`${label} date`}
            aria-invalid={Boolean(error)}
            aria-required={required}
            onChange={(e) => change(e.target.value, time)}
            style={{ width: "100%", minWidth: 0 }}
          />

          <input
            {...inputProps}
            type="time"
            value={time}
            aria-label={`${label} time`}
            aria-invalid={Boolean(error)}
            aria-required={required}
            onChange={(e) => change(date, e.target.value)}
            style={{ width: "100%", minWidth: 0 }}
          />
        </div>
      </Field>
    );
  }

  return (
    <Field
      label={label}
      error={error}
      hint={hint}
      required={required}
    >
      <input
        {...props}
        aria-label={label}
        aria-invalid={Boolean(error)}
        aria-required={required}
      />
    </Field>
  );
}

function TextArea({
  label,
  error,
  hint,
  required,
  ...props
}) {
  return (
    <Field
      label={label}
      error={error}
      hint={hint}
      required={required}
    >
      <textarea
        {...props}
        aria-label={label}
        aria-invalid={Boolean(error)}
        aria-required={required}
      />
    </Field>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder = "Select an option",
  error,
  required,
}) {
  return (
    <Field
      label={label}
      required={required}
      error={error}
    >
      <div className="ce-select">

        <select
          value={value}
          onChange={onChange}
          aria-label={label}
          aria-invalid={Boolean(error)}
          aria-required={required}
        >
          <option value="">
            {placeholder}
          </option>

          {options.map((option) => {
            const item =
              typeof option === "string"
                ? { value: option, label: option }
                : option;

            return (
              <option
                key={item.value}
                value={item.value}
              >
                {item.label}
              </option>
            );
          })}
        </select>

        <ChevronDown size={15} />

      </div>
    </Field>
  );
}

function SectionHeading({ title, description }) {
  return (
    <div className="ce-section-heading">
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  );
}


// ============================================================
// IMAGE UPLOAD
// ============================================================

function ImageUpload({
  value,
  onChange,
  title,
  description,
  error,
  variant = "poster",
}) {
  const inputRef = useRef(null);
  const requestRef = useRef(0);

  const [uploadError, setUploadError] = useState("");
  const [dragging, setDragging] = useState(false);

  const MAX_SIZE = 5 * 1024 * 1024;

  useEffect(() => {
    return () => {
      requestRef.current += 1;
    };
  }, []);

  function processFile(file) {
    if (!file) return;

    const requestId = ++requestRef.current;

    setUploadError("");

    const acceptedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!acceptedTypes.includes(file.type)) {
      setUploadError(
        "Please select a JPG, PNG, or WebP image."
      );

      return;
    }

    if (file.size > MAX_SIZE) {
      setUploadError(
        "The image must be 5 MB or smaller."
      );

      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      if (requestId !== requestRef.current) return;

      const image = new Image();

      image.onload = () => {
        if (requestId !== requestRef.current) return;

        onChange(reader.result);
      };

      image.onerror = () => {
        if (requestId !== requestRef.current) return;

        setUploadError("This image could not be opened.");
      };

      image.src = reader.result;
    };

    reader.onerror = () => {
      if (requestId !== requestRef.current) return;

      setUploadError("Unable to read the image.");
    };

    reader.readAsDataURL(file);
  }

  function removeImage() {
    requestRef.current += 1;

    onChange("");

    setUploadError("");

    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  return (
    <div className="ce-upload-container">

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(event) => {
          processFile(event.target.files?.[0]);

          event.target.value = "";
        }}
      />

      {value ? (
        <div className={`ce-upload-preview ${variant}`}>

          <img
            src={value}
            alt={title}
          />

          <div className="ce-upload-actions">

            <button
              type="button"
              className="ce-secondary-button"
              onClick={() => inputRef.current?.click()}
            >
              <Upload size={14} />
              Replace
            </button>

            <button
              type="button"
              className="ce-remove-image"
              aria-label={`Remove ${title}`}
              onClick={removeImage}
            >
              <Trash2 size={16} />
            </button>

          </div>

        </div>
      ) : (
        <button
          type="button"
          className={`ce-upload-zone ${
            dragging ? "is-dragging" : ""
          }`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();

            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();

            setDragging(false);

            processFile(event.dataTransfer.files?.[0]);
          }}
        >
          <ImagePlus size={25} strokeWidth={1.5} />

          <strong>{title}</strong>

          <span>{description}</span>

          <small>JPG, PNG or WebP · Maximum 5 MB</small>

        </button>
      )}

      {(uploadError || error) && (
        <small className="ce-field-error" role="alert">
          {uploadError || error}
        </small>
      )}

    </div>
  );
}


// ============================================================
// STEP 01 — EVENT DETAILS
// ============================================================

function EventDetailsStep({
  form,
  update,
  errors,
}) {
  return (
    <>
      <SectionHeading
        title="Event details"
        description="Provide the information that participants will see on your event registration page."
      />

      <div className="ce-form-section">

        <TextField
          label="Event name"
          required
          value={form.name}
          placeholder="e.g. Cebu Tech Summit 2026"
          maxLength={120}
          onChange={(e) =>
            update("name", e.target.value)
          }
          error={errors.name}
        />

        <SelectField
          label="Event category"
          required
          value={form.category}
          options={CATEGORIES}
          onChange={(e) =>
            update("category", e.target.value)
          }
          error={errors.category}
        />

        {form.category === "Other" && (
          <TextField
            label="Specify category"
            required
            maxLength={80}
            value={form.customCategory}
            onChange={(e) =>
              update("customCategory", e.target.value)
            }
            error={errors.customCategory}
          />
        )}

        <TextArea
          label="Event description"
          required
          rows={5}
          maxLength={3000}
          value={form.description}
          placeholder="What is your event about? Include relevant information for your participants."
          onChange={(e) =>
            update("description", e.target.value)
          }
          error={errors.description}
          hint={`${form.description.length} / 3000 characters`}
        />

      </div>

      <div className="ce-form-section">

        <div className="ce-subheading">
          <h3>Date and location</h3>

          <p>When and where your event will take place.</p>
        </div>

        <div className="ce-field-grid">

          <TextField
            label="Start date"
            type="date"
            required
            value={form.startDate}
            onChange={(e) =>
              update("startDate", e.target.value)
            }
            error={errors.startDate}
          />

          <TextField
            label="Start time"
            type="time"
            required
            value={form.startTime}
            onChange={(e) =>
              update("startTime", e.target.value)
            }
            error={errors.startTime}
          />

          <TextField
            label="End date"
            type="date"
            required
            min={form.startDate || undefined}
            value={form.endDate}
            onChange={(e) =>
              update("endDate", e.target.value)
            }
            error={errors.endDate}
          />

          <TextField
            label="End time"
            type="time"
            required
            value={form.endTime}
            onChange={(e) =>
              update("endTime", e.target.value)
            }
            error={errors.endTime}
          />

        </div>

        <TextField
          label="Event venue"
          required
          maxLength={250}
          value={form.venue}
          placeholder="Building, venue, or complete address"
          onChange={(e) =>
            update("venue", e.target.value)
          }
          error={errors.venue}
        />

        <div className="ce-inline-note">
          <Clock3 size={15} />

          All event times use Philippine Standard Time
          (UTC+08:00).
        </div>

      </div>

      <div className="ce-form-section">

        <div className="ce-subheading">
          <h3>Event poster</h3>

          <p>
            Upload the official artwork for this event.
            A landscape image is recommended.
          </p>
        </div>

        <ImageUpload
          value={form.poster}
          onChange={(value) => update("poster", value)}
          title="Upload event poster"
          description="Choose a file or drag and drop"
        />

      </div>
    </>
  );
}


// ============================================================
// STEP 02 — REGISTRATION
// ============================================================

function RegistrationStep({
  form,
  update,
  errors,
}) {
  const [newField, setNewField] = useState("");
  const [newFieldType, setNewFieldType] = useState("text");

  const [fieldMessage, setFieldMessage] = useState("");

  function updateField(id, patch) {
    update(
      "fields",
      form.fields.map((field) =>
        field.id === id
          ? { ...field, ...patch }
          : field
      )
    );
  }

  function addField() {
    const label = newField.trim();

    if (!label) {
      setFieldMessage("Enter a field name.");
      return;
    }

    if (
      form.fields.some(
        (field) =>
          field.label.toLowerCase() === label.toLowerCase()
      )
    ) {
      setFieldMessage("This field already exists.");
      return;
    }

    update("fields", [
      ...form.fields,
      {
        id: createId(),
        label,
        type: newFieldType,
        enabled: true,
        required: false,
        custom: true,
      },
    ]);

    setNewField("");
    setFieldMessage("");
  }

  return (
    <>
      <SectionHeading
        title="Registration"
        description="Define who can register, how many participants you can accommodate, and the information you need to collect."
      />

      <div className="ce-form-section">

        <div className="ce-subheading">
          <h3>Registration type</h3>

          <p>Choose how participants join your event.</p>
        </div>

        <div className="ce-choice-grid">

          <button
            type="button"
            className={`ce-choice ${
              form.type === "Free" ? "is-selected" : ""
            }`}
            aria-pressed={form.type === "Free"}
            onClick={() => update("type", "Free")}
          >
            <Ticket size={20} strokeWidth={1.6} />

            <div>
              <strong>Free registration</strong>
              <small>No payment required.</small>
            </div>

            <span className="ce-choice-radio" />

          </button>

          <button
            type="button"
            className={`ce-choice ${
              form.type === "Paid" ? "is-selected" : ""
            }`}
            aria-pressed={form.type === "Paid"}
            onClick={() => update("type", "Paid")}
          >
            <Wallet size={20} strokeWidth={1.6} />

            <div>
              <strong>Paid registration</strong>
              <small>Requires payment verification.</small>
            </div>

            <span className="ce-choice-radio" />

          </button>

        </div>

        <div className="ce-field-grid">

          <TextField
            label="Participant capacity"
            required
            type="number"
            min={1}
            step={1}
            placeholder="e.g. 300"
            value={form.capacity}
            onChange={(e) =>
              update("capacity", e.target.value)
            }
            error={errors.capacity}
          />

          <TextField
            label="Registration deadline"
            required
            type="datetime-local"
            value={form.registrationDeadline}
            onChange={(e) =>
              update("registrationDeadline", e.target.value)
            }
            error={errors.registrationDeadline}
          />

        </div>

      </div>

      <div className="ce-form-section">

        <div className="ce-subheading">
          <h3>Participant information</h3>

          <p>
            Select the fields that will appear on the
            public registration form.
          </p>
        </div>

        <div className="ce-registration-fields">

          <div className="ce-registration-heading">
            <span>Field name</span>
            <span>Enabled</span>
            <span>Required</span>
            <span />
          </div>

          {form.fields.map((field) => (
            <div
              className="ce-registration-row"
              key={field.id}
            >

              <div className="ce-registration-name">

                <strong>{field.label}</strong>

                <small>
                  {field.locked
                    ? "System field"
                    : field.type === "email"
                      ? "Email"
                      : field.type === "tel"
                        ? "Phone number"
                        : field.type === "number"
                          ? "Number"
                          : "Text"}
                </small>

              </div>

              <input
                type="checkbox"
                checked={field.enabled}
                disabled={field.locked}
                aria-label={`Enable ${field.label}`}
                onChange={(e) =>
                  updateField(field.id, {
                    enabled: e.target.checked,
                    required: e.target.checked
                      ? field.required
                      : false,
                  })
                }
              />

              <input
                type="checkbox"
                checked={field.required}
                disabled={field.locked || !field.enabled}
                aria-label={`Require ${field.label}`}
                onChange={(e) =>
                  updateField(field.id, {
                    required: e.target.checked,
                  })
                }
              />

              {field.custom ? (
                <button
                  type="button"
                  className="ce-icon-button ce-danger"
                  aria-label={`Remove ${field.label}`}
                  onClick={() =>
                    update(
                      "fields",
                      form.fields.filter(
                        (item) => item.id !== field.id
                      )
                    )
                  }
                >
                  <Trash2 size={15} />
                </button>
              ) : <span />}

            </div>
          ))}

        </div>

        {errors.fields && (
          <small className="ce-field-error">
            {errors.fields}
          </small>
        )}

        <div className="ce-custom-field">

          <TextField
            label="Custom field"
            value={newField}
            placeholder="e.g. Student ID number"
            maxLength={80}
            onChange={(e) => {
              setNewField(e.target.value);

              setFieldMessage("");
            }}
          />

          <SelectField
            label="Field type"
            value={newFieldType}
            options={[
              { value: "text", label: "Text" },
              { value: "email", label: "Email" },
              { value: "tel", label: "Phone number" },
              { value: "number", label: "Number" },
            ]}
            onChange={(e) =>
              setNewFieldType(e.target.value)
            }
          />

          <button
            type="button"
            className="ce-secondary-button"
            onClick={addField}
          >
            <Plus size={16} />
            Add field
          </button>

        </div>

        {fieldMessage && (
          <small className="ce-field-error">
            {fieldMessage}
          </small>
        )}

      </div>
    </>
  );
}


// ============================================================
// STEP 03 — PAYMENT CONFIGURATION
// ============================================================

function PaymentStep({
  form,
  update,
  errors,
}) {
  return (
    <>
      <SectionHeading
        title="Payment configuration"
        description="Configure the registration fee and provide payment instructions for your participants."
      />

      {form.type === "Free" ? (
        <div className="ce-notice">

          <CheckCircle2 size={20} />

          <div>
            <strong>No payment required</strong>

            <p>
              This event uses free registration. You can
              continue without configuring payment details.
            </p>
          </div>

        </div>
      ) : (
        <>
          <div className="ce-form-section">

            <TextField
              label="Registration fee (PHP)"
              type="number"
              min="0.01"
              step="0.01"
              required
              value={form.paymentAmount}
              placeholder="0.00"
              onChange={(e) =>
                update("paymentAmount", e.target.value)
              }
              error={errors.paymentAmount}
            />

            <SelectField
              label="Payment method"
              required
              value={form.paymentMethod}
              options={[
                "GCash",
                "Maya",
                "Bank transfer",
                "On-site payment",
                "Other",
              ]}
              onChange={(e) =>
                update("paymentMethod", e.target.value)
              }
              error={errors.paymentMethod}
            />

            <div className="ce-field-grid">

              <TextField
                label="Account name / recipient"
                required
                value={form.accountName}
                onChange={(e) =>
                  update("accountName", e.target.value)
                }
                error={errors.accountName}
              />

              <TextField
                label="Account number / payment reference"
                required
                value={form.accountNumber}
                onChange={(e) =>
                  update("accountNumber", e.target.value)
                }
                error={errors.accountNumber}
              />

            </div>

            <TextArea
              label="Payment instructions"
              required
              rows={5}
              value={form.paymentInstructions}
              placeholder="Explain how participants should complete their payment."
              onChange={(e) =>
                update("paymentInstructions", e.target.value)
              }
              error={errors.paymentInstructions}
            />

          </div>

          <div className="ce-form-section">

            <label className="ce-check-setting">

              <div>
                <strong>Require proof of payment</strong>

                <small>
                  Participants must upload proof for
                  organizer verification.
                </small>
              </div>

              <input
                type="checkbox"
                checked={form.requirePaymentProof}
                onChange={(e) =>
                  update(
                    "requirePaymentProof",
                    e.target.checked
                  )
                }
              />

            </label>

            <div className="ce-inline-note">
              <CircleAlert size={16} />

              Payment confirmation is handled separately
              in Attendee Management.
            </div>

          </div>
        </>
      )}
    </>
  );
}


// ============================================================
// STEP 04 — EVENT SCHEDULE
// ============================================================

function ScheduleStep({
  form,
  update,
  errors,
}) {
 function addSession() {
  update("sessions", [
    ...form.sessions,
    {
      id: createId(),
      name: "",
      start: joinDateTime(form.startDate),
      end: joinDateTime(form.endDate || form.startDate),
      speaker: "",
    },
  ]);
}

  function updateSession(id, key, value) {
    update(
      "sessions",
      form.sessions.map((session) =>
        session.id === id
          ? { ...session, [key]: value }
          : session
      )
    );
  }

  function removeSession(id) {
    update(
      "sessions",
      form.sessions.filter(
        (session) => session.id !== id
      )
    );
  }

  return (
    <>
      <SectionHeading
        title="Event schedule"
        description="Organize your program sessions and specify when participants can check in."
      />

      <div className="ce-form-section">

        <div className="ce-section-row">

          <div className="ce-subheading">
            <h3>Program sessions</h3>
            <p>Build your event's running order.</p>
          </div>

          <button
            type="button"
            className="ce-secondary-button"
            onClick={addSession}
          >
            <Plus size={15} />
            Add session
          </button>

        </div>

        {form.sessions.length === 0 && (
          <div className="ce-empty-sessions">

            <CalendarDays
              size={28}
              strokeWidth={1.4}
            />

            <strong>No sessions added</strong>

            <p>
              Add the first activity to your event program.
            </p>

            <button
              type="button"
              className="ce-text-button"
              onClick={addSession}
            >
              <Plus size={15} />
              Add first session
            </button>

          </div>
        )}

        {form.sessions.map((session, index) => (
          <div
            key={session.id}
            className="ce-session"
          >

            <div className="ce-session-header">

              <span>
                Session {String(index + 1).padStart(2, "0")}
              </span>

              <button
                type="button"
                className="ce-icon-button ce-danger"
                aria-label={`Remove session ${index + 1}`}
                onClick={() =>
                  removeSession(session.id)
                }
              >
                <Trash2 size={16} />
              </button>

            </div>

            <TextField
              label="Session title"
              required
              value={session.name}
              placeholder="e.g. Opening program"
              onChange={(e) =>
                updateSession(
                  session.id,
                  "name",
                  e.target.value
                )
              }
            />

            <div className="ce-field-grid">

              <TextField
                label="Session starts"
                type="datetime-local"
                required
                value={session.start}
                onChange={(e) =>
                  updateSession(
                    session.id,
                    "start",
                    e.target.value
                  )
                }
              />

              <TextField
                label="Session ends"
                type="datetime-local"
                required
                value={session.end}
                onChange={(e) =>
                  updateSession(
                    session.id,
                    "end",
                    e.target.value
                  )
                }
              />

            </div>

            <TextField
              label="Speaker / Facilitator"
              value={session.speaker}
              placeholder="Optional"
              onChange={(e) =>
                updateSession(
                  session.id,
                  "speaker",
                  e.target.value
                )
              }
            />

          </div>
        ))}

        {errors.sessions && (
          <small className="ce-field-error">
            {errors.sessions}
          </small>
        )}

      </div>

      <div className="ce-form-section">

        <div className="ce-subheading">
          <h3>Attendance check-in window</h3>

          <p>
            Specify when attendance scanning will be allowed.
          </p>
        </div>

        <div className="ce-field-grid">

          <TextField
            label="Check-in opens"
            required
            type="datetime-local"
            value={form.checkInStart}
            onChange={(e) =>
              update("checkInStart", e.target.value)
            }
            error={errors.checkInStart}
          />

          <TextField
            label="Check-in closes"
            required
            type="datetime-local"
            value={form.checkInEnd}
            onChange={(e) =>
              update("checkInEnd", e.target.value)
            }
            error={errors.checkInEnd}
          />

        </div>

      </div>
    </>
  );
}


// ============================================================
// DIGITAL PASS EDITOR
//
// Drag the participant name and QR placeholders.
// Positions are stored as percentages of the template.
// ============================================================

function DigitalPassPreview({
  form,
  update,
  interactive = true,
}) {
  const canvasRef = useRef(null);
  const dragRef = useRef(null);

  const [ratio, setRatio] = useState(2 / 3);
  const [selected, setSelected] = useState("namePosition");

  function beginDrag(event, key) {
    if (!interactive || event.button !== 0) return;

    const rect =
      canvasRef.current?.getBoundingClientRect();

    if (!rect) return;

    event.preventDefault();

    event.currentTarget.setPointerCapture(
      event.pointerId
    );

    dragRef.current = {
      key,
      startX: event.clientX,
      startY: event.clientY,
      originalX: form[key].x,
      originalY: form[key].y,
      rect,
    };

    setSelected(key);
  }

  function moveDrag(event) {
    const drag = dragRef.current;

    if (!drag || !interactive) return;

    const x =
      drag.originalX +
      ((event.clientX - drag.startX) /
        drag.rect.width) * 100;

    const y =
      drag.originalY +
      ((event.clientY - drag.startY) /
        drag.rect.height) * 100;

    update(drag.key, {
      ...form[drag.key],
      x: clamp(x, 0, 100),
      y: clamp(y, 0, 100),
    });
  }

  function stopDrag() {
    dragRef.current = null;
  }

  function updatePosition(key, value) {
    const position = form[selected];

    update(selected, {
      ...position,
      [key]: Number(value),
    });
  }

  return (
    <div className="ce-pass-editor">

      <div className="ce-pass-workspace">

        <div className="ce-pass-toolbar">
          <span>Template preview</span>

          <Eye size={15} />
        </div>

        <div
          ref={canvasRef}
          className="ce-pass-canvas"
          style={{ aspectRatio: ratio }}
        >

          {form.passTemplate ? (
            <img
              src={form.passTemplate}
              alt="Digital event pass template"
              draggable={false}
              onLoad={(e) => {
                const image = e.currentTarget;

                if (image.naturalHeight) {
                  setRatio(
                    image.naturalWidth /
                    image.naturalHeight
                  );
                }
              }}
            />
          ) : (
            <div className="ce-default-pass">

              <Ticket size={30} strokeWidth={1.4} />

              <strong>KITAKIT</strong>

              <span>
                {form.passLabel || "Event Pass"}
              </span>

            </div>
          )}

          <button
            type="button"
            className={`ce-pass-element ce-pass-name ${
              interactive && selected === "namePosition"
                ? "is-selected"
                : ""
            }`}
            style={{
              left: `${form.namePosition.x}%`,
              top: `${form.namePosition.y}%`,
              fontSize: `${form.namePosition.size}cqw`,
            }}
            aria-label="Position participant name"
            disabled={!interactive}
            onFocus={() => setSelected("namePosition")}
            onPointerDown={(event) =>
              beginDrag(event, "namePosition")
            }
            onPointerMove={moveDrag}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            onLostPointerCapture={stopDrag}
          >
            Juan Dela Cruz
          </button>

          <button
            type="button"
            className={`ce-pass-element ce-pass-qr ${
              interactive && selected === "qrPosition"
                ? "is-selected"
                : ""
            }`}
            style={{
              left: `${form.qrPosition.x}%`,
              top: `${form.qrPosition.y}%`,
              width: `${form.qrPosition.size}%`,
            }}
            aria-label="Position attendance QR code"
            disabled={!interactive}
            onFocus={() => setSelected("qrPosition")}
            onPointerDown={(event) =>
              beginDrag(event, "qrPosition")
            }
            onPointerMove={moveDrag}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            onLostPointerCapture={stopDrag}
          >
            <QrCode strokeWidth={1.6} />
            <small>QR preview</small>
          </button>

        </div>

        <small className="ce-pass-disclaimer">
          Sample name and non-scannable QR placeholder.
        </small>

      </div>

      {interactive && (

        <div className="ce-pass-properties">

          <h3>Dynamic fields</h3>

          <button
            type="button"
            className={`ce-layer ${
              selected === "namePosition"
                ? "is-selected"
                : ""
            }`}
            onClick={() => setSelected("namePosition")}
          >
            <Type size={17} />
            <span>Participant name</span>
            {selected === "namePosition" && (
              <Check size={14} />
            )}
          </button>

          <button
            type="button"
            className={`ce-layer ${
              selected === "qrPosition"
                ? "is-selected"
                : ""
            }`}
            onClick={() => setSelected("qrPosition")}
          >
            <QrCode size={17} />
            <span>Attendance QR</span>
            {selected === "qrPosition" && (
              <Check size={14} />
            )}
          </button>

          <div className="ce-property-divider" />

          <h3>Position and size</h3>

          <label className="ce-range">

            <span>
              Horizontal position

              <strong>
                {Math.round(form[selected].x)}%
              </strong>
            </span>

            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={form[selected].x}
              onChange={(e) =>
                updatePosition("x", e.target.value)
              }
            />

          </label>

          <label className="ce-range">

            <span>
              Vertical position

              <strong>
                {Math.round(form[selected].y)}%
              </strong>
            </span>

            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={form[selected].y}
              onChange={(e) =>
                updatePosition("y", e.target.value)
              }
            />

          </label>

          <label className="ce-range">

            <span>
              Size

              <strong>
                {form[selected].size}%
              </strong>
            </span>

            <input
              type="range"
              min={selected === "namePosition" ? 3 : 15}
              max={selected === "namePosition" ? 10 : 50}
              step={selected === "namePosition" ? 0.5 : 1}
              value={form[selected].size}
              onChange={(e) =>
                updatePosition("size", e.target.value)
              }
            />

          </label>

          <button
            type="button"
            className="ce-secondary-button"
            onClick={() =>
              update(
                selected,
                selected === "namePosition"
                  ? { x: 50, y: 42, size: 5 }
                  : { x: 50, y: 72, size: 27 }
              )
            }
          >
            Reset position
          </button>

          <p className="ce-property-hint">
            Drag an element directly on the template or
            adjust its position using these controls.
          </p>

        </div>

      )}

    </div>
  );
}


// ============================================================
// STEP 05 — DIGITAL EVENT PASS
// ============================================================

function DigitalPassStep({
  form,
  update,
  errors,
}) {
  return (
    <>
      <SectionHeading
        title="Digital event pass"
        description="Customize the personalized pass that confirmed participants will receive."
      />

      <div className="ce-form-section">

        <TextField
          label="Event pass label"
          required
          maxLength={80}
          value={form.passLabel}
          placeholder="e.g. Conference Pass"
          onChange={(e) =>
            update("passLabel", e.target.value)
          }
          error={errors.passLabel}
        />

        <Field
          label="Pass template"
          required
          hint="Upload your existing ID or event pass artwork."
        >
          <ImageUpload
            variant="template"
            value={form.passTemplate}
            onChange={(value) =>
              update("passTemplate", value)
            }
            title="Upload pass template"
            description="Portrait or landscape image"
            error={errors.passTemplate}
          />
        </Field>

      </div>

      <div className="ce-form-section">

        <div className="ce-subheading">

          <h3>Template editor</h3>

          <p>
            Position the participant name and attendance
            QR code on your template.
          </p>

        </div>

        <DigitalPassPreview
          form={form}
          update={update}
        />

        <div className="ce-inline-note">
          <CircleAlert size={15} />

          Unique attendance QR codes are generated by the
          backend for confirmed participants. This editor
          only defines their appearance and placement.
        </div>

      </div>
    </>
  );
}


// ============================================================
// REVIEW COMPONENTS
// ============================================================

function ReviewSection({
  title,
  onEdit,
  children,
}) {
  return (
    <section className="ce-review-section">

      <div className="ce-review-section-header">

        <h3>{title}</h3>

        <button
          type="button"
          className="ce-text-button"
          onClick={onEdit}
        >
          Edit
        </button>

      </div>

      {children}

    </section>
  );
}

function ReviewItem({ label, value }) {
  return (
    <div className="ce-review-item">
      <span>{label}</span>

      <strong>{value || "Not configured"}</strong>
    </div>
  );
}


// ============================================================
// STEP 06 — REVIEW AND PUBLISH
// ============================================================

function ReviewStep({
  form,
  steps,
  onNavigate,
}) {
  const category =
    form.category === "Other"
      ? form.customCategory
      : form.category;

  const checks = steps
    .filter((step) => step.id !== "review")
    .map((step) => ({
      ...step,
      valid: Object.keys(
        validateStep(step.id, form)
      ).length === 0,
    }));

  return (
    <>
      <SectionHeading
        title="Review your event"
        description="Confirm your event information and configuration before opening it to participants."
      />

      <div className="ce-review-summary">

        {form.poster ? (
          <img
            src={form.poster}
            alt="Event poster preview"
          />
        ) : (
          <div className="ce-review-placeholder">
            <CalendarDays size={30} strokeWidth={1.4} />
          </div>
        )}

        <div>

          <span className="ce-review-category">
            {category || "Event"}
          </span>

          <h2>{form.name || "Untitled event"}</h2>

          <p>{form.venue}</p>

          <small>
            {formatDate(form.startDate)}
          </small>

        </div>

      </div>

      <ReviewSection
        title="Event information"
        onEdit={() => onNavigate("details")}
      >

        <div className="ce-review-grid">

          <ReviewItem
            label="Category"
            value={category}
          />

          <ReviewItem
            label="Venue"
            value={form.venue}
          />

          <ReviewItem
            label="Event starts"
            value={`${formatDate(form.startDate)} · ${form.startTime}`}
          />

          <ReviewItem
            label="Event ends"
            value={`${formatDate(form.endDate)} · ${form.endTime}`}
          />

        </div>

        <p className="ce-review-description">
          {form.description}
        </p>

      </ReviewSection>

      <ReviewSection
        title="Registration"
        onEdit={() => onNavigate("registration")}
      >

        <div className="ce-review-grid">

          <ReviewItem
            label="Registration type"
            value={form.type}
          />

          <ReviewItem
            label="Capacity"
            value={`${form.capacity} participants`}
          />

          <ReviewItem
            label="Registration deadline"
            value={`${formatDate(
              form.registrationDeadline
            )} · ${form.registrationDeadline.slice(11, 16)}`}
          />

          <ReviewItem
            label="Registration fields"
            value={`${
              form.fields.filter(
                (field) => field.enabled
              ).length
            } fields`}
          />

        </div>

      </ReviewSection>

      {form.type === "Paid" && (

        <ReviewSection
          title="Payment"
          onEdit={() => onNavigate("payment")}
        >

          <div className="ce-review-grid">

            <ReviewItem
              label="Registration fee"
              value={formatMoney(form.paymentAmount)}
            />

            <ReviewItem
              label="Payment method"
              value={form.paymentMethod}
            />

            <ReviewItem
              label="Recipient"
              value={form.accountName}
            />

            <ReviewItem
              label="Proof of payment"
              value={
                form.requirePaymentProof
                  ? "Required"
                  : "Optional"
              }
            />

          </div>

        </ReviewSection>

      )}

      <ReviewSection
        title="Program and attendance"
        onEdit={() => onNavigate("schedule")}
      >

        <div className="ce-review-sessions">

          {[...form.sessions]
            .sort((a, b) =>
              a.start.localeCompare(b.start)
            )
            .map((session) => (

              <div key={session.id}>

                <span>
                  {formatDate(session.start)} ·{" "}
                  {session.start.slice(11, 16)}
                  {" – "}
                  {session.end.slice(11, 16)}
                </span>

                <strong>{session.name}</strong>

              </div>

            ))}

        </div>

        <div className="ce-review-grid">

          <ReviewItem
            label="Check-in opens"
            value={`${formatDate(form.checkInStart)} · ${form.checkInStart.slice(11, 16)}`}
          />

          <ReviewItem
            label="Check-in closes"
            value={`${formatDate(form.checkInEnd)} · ${form.checkInEnd.slice(11, 16)}`}
          />

        </div>

      </ReviewSection>

      <ReviewSection
        title="Digital event pass"
        onEdit={() => onNavigate("pass")}
      >

        <ReviewItem
          label="Pass label"
          value={form.passLabel}
        />

        <div className="ce-review-pass">

          <DigitalPassPreview
            form={form}
            interactive={false}
          />

        </div>

      </ReviewSection>

      <div className="ce-publish-checklist">

        <h3>Publishing checklist</h3>

        {checks.map((check) => (

          <div key={check.id}>

            {check.valid ? (
              <CheckCircle2
                size={17}
                className="ce-success"
              />
            ) : (
              <CircleAlert
                size={17}
                className="ce-warning"
              />
            )}

            <span>{check.title}</span>

            <small>
              {check.valid
                ? "Complete"
                : "Needs attention"}
            </small>

          </div>

        ))}

      </div>
    </>
  );
}


// ============================================================
// MAIN CREATE EVENT PAGE
// ============================================================

// Drafts and published (upcoming or ongoing) events can be edited.
const EDITABLE_STATUSES = ["Draft", "Published", "Ongoing"];

export default function CreateEvent() {
  const context = useOutletContext() || {};
  const workspace = useWorkspace();
  const [params] = useSearchParams();

  // ?draft=<id> reopens a draft; ?edit=<id> edits a published event.
  const draftId = params.get("edit") || params.get("draft");

  const draft = workspace.events.find(
    (event) =>
      String(event.id) === draftId &&
      EDITABLE_STATUSES.includes(event.status)
  );

  if (draftId && !draft) {
    const heading = workspace.error
      ? "Unable to load event"
      : workspace.loaded
        ? "Event unavailable"
        : "Loading event…";

    const description =
      workspace.error ||
      (workspace.loaded
        ? "This event does not exist, can no longer be edited (cancelled or completed), or belongs to another organizer."
        : "Getting your saved event from the server.");

    return (
      <section
        className="ce-card"
        aria-live="polite"
      >
        <h2>{heading}</h2>
        <p>{description}</p>

        {workspace.error && (
          <button
            type="button"
            onClick={() => refreshWorkspace()}
          >
            Try again
          </button>
        )}

        <Link to="/organizer/events">
          Back to events
        </Link>
      </section>
    );
  }

  return (
    <CreateEventForm
      key={draftId || "new"}
      draft={draft}
      context={context}
    />
  );
}

function CreateEventForm({ draft, context }) {
  const navigate = useNavigate();

  const {
    onSaveEventDraft,
    onPublishEvent,
    onUpdateEvent,
  } = context;

  // Editing an event that is already published.
  const isLive =
    draft?.status === "Published" ||
    draft?.status === "Ongoing";


const [form, setForm] = useState(() => {
  const initial = createInitialForm();

  if (!draft) return initial;

  const savedFields = draft.registrationFields || [];

  return {
    ...initial,
    ...draft,

    capacity:
      draft.capacity == null ? "" : String(draft.capacity),

    category: CATEGORIES.includes(draft.category)
      ? draft.category
      : "Other",

    customCategory: CATEGORIES.includes(draft.category)
      ? ""
      : draft.category || "",

    poster: draft.posterUrl || "",

    fields: [
      ...initial.fields.map((field) => {
        const savedField = savedFields.find(
          (saved) => saved.id === field.id
        );

        return {
          ...field,
          ...savedField,
          enabled: Boolean(field.locked || savedField),
          required: field.locked
            ? true
            : Boolean(savedField?.required),
        };
      }),

      ...savedFields
        .filter(
          (field) =>
            !initial.fields.some(
              (original) => original.id === field.id
            )
        )
        .map((field) => ({
          ...field,
          enabled: true,
          custom: true,
        })),
    ],

    paymentAmount: draft.payment?.amount || "",
    paymentMethod: draft.payment?.method || "",
    accountName: draft.payment?.accountName || "",
    accountNumber: draft.payment?.accountNumber || "",

    paymentInstructions:
      draft.payment?.instructions || "",

    requirePaymentProof:
      draft.payment?.requireProof ?? true,

    checkInStart: draft.attendance?.checkInStart || "",
    checkInEnd: draft.attendance?.checkInEnd || "",

    passLabel:
      draft.digitalPass?.label || initial.passLabel,

    passTemplate: draft.digitalPass?.template || "",

    namePosition:
      draft.digitalPass?.namePosition ||
      initial.namePosition,

    qrPosition:
      draft.digitalPass?.qrPosition ||
      initial.qrPosition,
  };
});

  const [currentStep, setCurrentStep] =
    useState("details");

  const [furthestStep, setFurthestStep] =
    useState(0);

  const [errors, setErrors] = useState({});
  const [dirty, setDirty] = useState(false);

  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  const requestLock = useRef(false);
  const contentRef = useRef(null);


  // Hide payment configuration for free events.

  const steps = STEPS.filter(
    (step) =>
      step.id !== "payment" ||
      form.type === "Paid"
  );

  const activeIndex = steps.findIndex(
    (step) => step.id === currentStep
  );

  const isLastStep = currentStep === "review";

  const progress =
    ((activeIndex + 1) / steps.length) * 100;


  // Warn before browser refresh or closing the tab.

  useEffect(() => {
    if (!dirty) return;

    function beforeUnload(event) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener(
      "beforeunload",
      beforeUnload
    );

    return () => {
      window.removeEventListener(
        "beforeunload",
        beforeUnload
      );
    };
  }, [dirty]);


  function update(key, value) {
  if (requestLock.current) return;

  setForm((previous) =>
    updateEventDates(previous, key, value)
  );

  setErrors((previous) => {
    const next = { ...previous };

    delete next[key];

    if (key === "startDate" || key === "endDate") {
      delete next.endDate;
      delete next.registrationDeadline;
      delete next.checkInStart;
      delete next.checkInEnd;
      delete next.sessions;
    }

    return next;
  });

  if (key === "type") {
    setFurthestStep(1);
  }

  setDirty(true);
  setMessage("");
}


  function moveToStep(stepId) {
    setCurrentStep(stepId);

    setErrors({});
    setMessage("");

    requestAnimationFrame(() => {
      contentRef.current?.scrollIntoView({
        behavior: "auto",
        block: "start",
      });

      contentRef.current?.focus({
        preventScroll: true,
      });
    });
  }


  function handleStepClick(stepId, index) {
    if (requestLock.current) return;

    if (index <= furthestStep) {
      moveToStep(stepId);
    }
  }


  function handleNext() {
    if (requestLock.current) return;

    const validation =
      validateStep(currentStep, form);

    setErrors(validation);

    if (Object.keys(validation).length) {
      setMessage(
        "Complete the highlighted fields before continuing."
      );

      return;
    }

    const nextStep = steps[activeIndex + 1];

    if (nextStep) {
      setFurthestStep((previous) =>
        Math.max(previous, activeIndex + 1)
      );

      moveToStep(nextStep.id);
    }
  }


  function handleBack() {
    if (requestLock.current) return;

    const previousStep = steps[activeIndex - 1];

    if (previousStep) {
      moveToStep(previousStep.id);
    }
  }


  function handleExit() {
    if (requestLock.current) return;

    if (
      dirty &&
      !window.confirm(
        "Leave this page? Unsaved event changes will be lost."
      )
    ) {
      return;
    }

    navigate("/organizer/events");
  }


  // ==========================================================
  // BUILD EVENT PAYLOAD
  //
  // Frontend and backend developers can use this
  // shared data structure for integration.
  // ==========================================================

  function buildPayload() {
    return {
      id: draft?.id,
createdAt: draft?.createdAt,
      name: form.name.trim(),

      category:
        form.category === "Other"
          ? form.customCategory.trim()
          : form.category,

      description: form.description.trim(),
      venue: form.venue.trim(),

      date: form.startDate,

      startDate: form.startDate,
      endDate: form.endDate,

      startTime: form.startTime,
      endTime: form.endTime,

      timeZone: "Asia/Manila",

      posterUrl: form.poster,

      type: form.type,
      capacity: Number(form.capacity) || 0,

      registrationDeadline:
        form.registrationDeadline,

      registrationFields:
        form.fields
          .filter((field) => field.enabled)
          .map((field) => ({
            id: field.id,
            label: field.label.trim(),
            type: field.type,
            required: field.required,
          })),

      payment:
        form.type === "Paid"
          ? {
              amount: Number(form.paymentAmount) || 0,
              currency: "PHP",
              method: form.paymentMethod,
              accountName: form.accountName,
              accountNumber: form.accountNumber,
              instructions: form.paymentInstructions,
              requireProof: form.requirePaymentProof,
            }
          : null,

      sessions: [...form.sessions].sort(
        (a, b) => a.start.localeCompare(b.start)
      ),

      attendance: {
        checkInStart: form.checkInStart,
        checkInEnd: form.checkInEnd,
      },

      digitalPass: {
        label: form.passLabel,
        template: form.passTemplate,

        namePosition: form.namePosition,
        qrPosition: form.qrPosition,
      },

      // Initial values for a newly created event.

      registered: 0,
      confirmed: 0,
      checkedIn: 0,
      revenue: 0,
    };
  }


  // ==========================================================
  // SAVE DRAFT
  // ==========================================================

  async function handleSaveDraft() {
    if (requestLock.current) return;

    if (!form.name.trim()) {
      moveToStep("details");

      setErrors({
        name: "Enter an event name before saving.",
      });

      return;
    }

    if (typeof onSaveEventDraft !== "function") {
      setMessage(
        "Draft storage is not connected. Your current form remains unchanged."
      );

      return;
    }

    requestLock.current = true;

    setBusy("draft");
    setMessage("");

    try {
      const result = await onSaveEventDraft(buildPayload());

      if (!result || result.id == null) {
        throw new Error(
          "The draft was not confirmed as saved."
        );
      }

      setDirty(false);

      navigate("/organizer/events");

    } catch (error) {
      setMessage(
        error?.message || "Unable to save your event draft."
      );

    } finally {
      requestLock.current = false;

      setBusy("");
    }
  }


  // ==========================================================
  // PUBLISH EVENT
  //
  // No public event is fabricated in the frontend.
  // The backend must confirm successful publication.
  // ==========================================================

  async function handlePublish() {
    if (requestLock.current) return;

    if (isLive) {
      await handleSaveChanges();
      return;
    }

    for (const step of steps) {
      if (step.id === "review") continue;

      const validation =
        validateStep(step.id, form);

      if (Object.keys(validation).length) {
        moveToStep(step.id);

        setErrors(validation);

        setMessage(
          "Complete this section before publishing."
        );

        return;
      }
    }

    const eventStart = new Date(
      `${form.startDate}T${form.startTime}:00+08:00`
    ).getTime();

    const deadline = new Date(
      `${form.registrationDeadline}:00+08:00`
    ).getTime();

    if (
      !Number.isFinite(eventStart) ||
      eventStart <= Date.now() ||
      !Number.isFinite(deadline) ||
      deadline <= Date.now()
    ) {
      setMessage(
        "The event and registration deadline must be in the future before publishing."
      );

      return;
    }

    if (typeof onPublishEvent !== "function") {
      setMessage(
        "Publishing is not connected yet. Save your event as a draft instead."
      );

      return;
    }

    const confirmed = window.confirm(
      "Publish this event and make registration available to participants?"
    );

    if (!confirmed) return;

    requestLock.current = true;

    setBusy("publish");
    setMessage("");

 try {
  const result = await onPublishEvent(buildPayload());

  if (
    !result ||
    result.id == null ||
    String(result.status).toLowerCase() !== "published"
  ) {
    throw new Error("The event was not saved.");
  }

  setDirty(false);

  // Open this event's attendance page and registration QR.
  navigate(
    `/organizer/attendance?event=${encodeURIComponent(
      result.id
    )}`
  );
} catch (error) {
  setMessage(
    error?.message || "Unable to publish your event."
  );
} finally {
  requestLock.current = false;
  setBusy("");
}
  }


  // ==========================================================
  // SAVE CHANGES TO A PUBLISHED EVENT
  //
  // The event stays published; the backend confirms the update.
  // ==========================================================

  async function handleSaveChanges() {
    if (requestLock.current) return;

    for (const step of steps) {
      if (step.id === "review") continue;

      const validation =
        validateStep(step.id, form);

      if (Object.keys(validation).length) {
        moveToStep(step.id);

        setErrors(validation);

        setMessage(
          "Complete this section before saving your changes."
        );

        return;
      }
    }

    if (typeof onUpdateEvent !== "function") {
      setMessage(
        "Editing published events is not connected."
      );

      return;
    }

    const confirmed = window.confirm(
      "Save these changes? They are visible to participants right away."
    );

    if (!confirmed) return;

    requestLock.current = true;

    setBusy("publish");
    setMessage("");

    try {
      const result = await onUpdateEvent(buildPayload());

      if (!result || result.id == null) {
        throw new Error("The changes were not saved.");
      }

      setDirty(false);

      navigate("/organizer/events");
    } catch (error) {
      setMessage(
        error?.message || "Unable to save your changes."
      );
    } finally {
      requestLock.current = false;
      setBusy("");
    }
  }


  // ==========================================================
  // STEP RENDERING
  // ==========================================================

  const stepProps = {
    form,
    update,
    errors,
  };

  function renderStep() {
    switch (currentStep) {
      case "details":
        return <EventDetailsStep {...stepProps} />;

      case "registration":
        return <RegistrationStep {...stepProps} />;

      case "payment":
        return <PaymentStep {...stepProps} />;

      case "schedule":
        return <ScheduleStep {...stepProps} />;

      case "pass":
        return <DigitalPassStep {...stepProps} />;

      case "review":
        return (
          <ReviewStep
            form={form}
            steps={steps}
            onNavigate={moveToStep}
          />
        );

      default:
        return null;
    }
  }


  // ==========================================================
  // PAGE RENDER
  // ==========================================================

  return (
    <section className="org-create-event">

      {/* BREADCRUMB */}

      <div className="ce-breadcrumb">

        <button
          type="button"
          onClick={handleExit}
          disabled={Boolean(busy)}
        >
          <ArrowLeft size={15} />
          Events
        </button>

        <span>/</span>

        <span>{isLive ? "Edit event" : "Create event"}</span>

      </div>


      {/* PAGE HEADER */}

      <header className="ce-page-header">

        <div>

          <h1>{isLive ? "Edit event" : "Create event"}</h1>

          <p>
            {isLive
              ? "Update your published event. Participants see the changes right away."
              : "Configure your event and prepare it for registration."}
          </p>

        </div>

        <button
          type="button"
          className="ce-secondary-button ce-save-button"
          onClick={isLive ? handleSaveChanges : handleSaveDraft}
          disabled={Boolean(busy)}
        >
          {busy === "draft" || (isLive && busy === "publish") ? (
            <LoaderCircle
              size={16}
              className="ce-spinner"
            />
          ) : (
            <Save size={16} />
          )}

          {busy === "draft" || (isLive && busy === "publish")
            ? "Saving..."
            : isLive
              ? "Save changes"
              : "Save draft"}

        </button>

      </header>


      {/* MAIN WORKSPACE */}

      <div className="ce-workspace">

        {/* STEP NAVIGATION */}

        <aside className="ce-sidebar">

          <div className="ce-step-navigation">

            <span className="ce-sidebar-label">
              CONFIGURATION
            </span>

            <nav aria-label="Event creation steps">

              {steps.map((step, index) => {

                const active =
                  currentStep === step.id;

                const complete =
                  index < activeIndex &&
                  Object.keys(
                    validateStep(step.id, form)
                  ).length === 0;

                return (

                  <button
                    key={step.id}
                    type="button"
                    className={[
                      "ce-step",
                      active && "is-active",
                      complete && "is-complete",
                    ].filter(Boolean).join(" ")}
                    disabled={
                      index > furthestStep ||
                      Boolean(busy)
                    }
                    aria-current={
                      active ? "step" : undefined
                    }
                    onClick={() =>
                      handleStepClick(step.id, index)
                    }
                  >

                    <span className="ce-step-number">

                      {complete ? (
                        <Check size={14} />
                      ) : (
                        String(index + 1).padStart(2, "0")
                      )}

                    </span>

                    <span className="ce-step-text">

                      <strong>{step.title}</strong>

                      <small>
                        {step.description}
                      </small>

                    </span>

                  </button>

                );
              })}

            </nav>

            <div className="ce-step-progress">

              <div>

                <span>Configuration progress</span>

                <strong>
                  {activeIndex + 1}/{steps.length}
                </strong>

              </div>

              <div
                className="ce-progress-track"
                role="progressbar"
                aria-label="Current configuration step"
                aria-valuemin={0}
                aria-valuemax={steps.length}
                aria-valuenow={activeIndex + 1}
              >
                <div
                  style={{ width: `${progress}%` }}
                />
              </div>

            </div>

            <div className="ce-sidebar-note">

              <FileText size={15} />

              <p>
                {isLive
                  ? "This event is live. Saved changes apply to it right away."
                  : "You can save your event as a draft and finish its configuration later."}
              </p>

            </div>

          </div>

        </aside>


        {/* FORM CONTENT */}

        <main
          className="ce-content"
          ref={contentRef}
          tabIndex={-1}
        >

          <fieldset
            className="ce-step-fieldset"
            disabled={Boolean(busy)}
          >

            <div
              key={currentStep}
              className="ce-step-content"
            >
              {renderStep()}
            </div>

          </fieldset>


          {/* VALIDATION AND FEEDBACK */}

          {message && (

            <div
              className="ce-message"
              role="alert"
            >

              <CircleAlert size={18} />

              <span>{message}</span>

              <button
                type="button"
                className="ce-icon-button"
                aria-label="Dismiss message"
                onClick={() => setMessage("")}
              >
                <X size={16} />
              </button>

            </div>

          )}


          {/* FORM NAVIGATION */}

          <footer className="ce-form-footer">

            <div className="ce-footer-information">

              <span>
                Step {activeIndex + 1} of {steps.length}
              </span>

              <small>* Required information</small>

            </div>

            <div className="ce-footer-actions">

              {activeIndex > 0 ? (

                <button
                  type="button"
                  className="ce-secondary-button"
                  onClick={handleBack}
                  disabled={Boolean(busy)}
                >
                  <ArrowLeft size={15} />
                  Back
                </button>

              ) : (

                <button
                  type="button"
                  className="ce-secondary-button"
                  onClick={handleExit}
                  disabled={Boolean(busy)}
                >
                  Cancel
                </button>

              )}

              <button
                type="button"
                className="ce-primary-button"
                disabled={Boolean(busy)}
                onClick={
                  isLastStep
                    ? handlePublish
                    : handleNext
                }
              >

                {busy === "publish" ? (

                  <>
                    <LoaderCircle
                      size={16}
                      className="ce-spinner"
                    />
                    {isLive ? "Saving..." : "Publishing..."}
                  </>

                ) : isLastStep ? (

                  <>
                    {isLive ? "Save changes" : "Publish event"}
                    <Check size={16} />
                  </>

                ) : (

                  <>
                    Continue
                    <ArrowRight size={16} />
                  </>

                )}

              </button>

            </div>

          </footer>

        </main>

      </div>

      <div className="ce-page-footer">

        <span>KITAKIT / Event workspace</span>

        <span>Event configuration</span>

      </div>

    </section>
  );
}