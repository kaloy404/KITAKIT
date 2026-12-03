// Globe marker position [longitude, latitude] per organizer country.
// Organizer countries come from the browser time zone at sign-up.
export const COUNTRY_LOCATIONS = {
  Philippines: [122, 12],
  Singapore: [104, 1],
  Malaysia: [102, 4],
  Indonesia: [118, -2],
  Thailand: [101, 15],
  Vietnam: [106, 16],
  Cambodia: [105, 12],
  Myanmar: [96, 21],
  Brunei: [115, 4.5],
  Japan: [138, 37],
  "South Korea": [128, 36],
  China: [104, 35],
  Taiwan: [121, 24],
  "Hong Kong": [114, 22.3],
  India: [79, 22],
  Pakistan: [70, 30],
  Bangladesh: [90, 24],
  "Sri Lanka": [81, 7.8],
  Nepal: [84, 28],
  "United Arab Emirates": [54, 24],
  "Saudi Arabia": [45, 24],
  Qatar: [51, 25.3],
  Australia: [134, -25],
  "New Zealand": [174, -41],
  "United States": [-98, 38],
  Canada: [-106, 56],
  Mexico: [-102, 23],
  Brazil: [-51, -10],
  "United Kingdom": [-2, 54],
  Ireland: [-8, 53],
  Germany: [10, 51],
  France: [2, 46],
  Spain: [-4, 40],
  Italy: [12, 42],
  Netherlands: [5, 52],
  "South Africa": [24, -29],
  Nigeria: [8, 9],
  Kenya: [38, 0],
  Egypt: [30, 27],
};

export const INITIAL_ORGANIZERS = [
  {
    id: 1,
    name: "Alex Reyes",
    email: "alex@example.com",
    organization: "Reyes Events",
    country: "Philippines",
    events: 12,
    status: "Active",
    joined: "2026-11-24",
  },
  {
    id: 2,
    name: "Maya Santos",
    email: "maya@example.com",
    organization: "Maya Creative Studio",
    country: "Philippines",
    events: 8,
    status: "Active",
    joined: "2026-11-22",
  },
  {
    id: 3,
    name: "Jamie Lee",
    email: "jamie@example.com",
    organization: "Gather Studio",
    country: "Singapore",
    events: 5,
    status: "Deactivated",
    joined: "2026-11-19",
  },
  {
    id: 4,
    name: "Sam Morgan",
    email: "sam@example.com",
    organization: "Morgan Experiences",
    country: "Australia",
    events: 3,
    status: "Active",
    joined: "2026-11-18",
  },
  {
    id: 5,
    name: "Isabel Cruz",
    email: "isabel@example.com",
    organization: "Cruz Productions",
    country: "Philippines",
    events: 6,
    status: "Active",
    joined: "2026-11-16",
  },
  {
    id: 6,
    name: "Noah Wilson",
    email: "noah@example.com",
    organization: "Open House Events",
    country: "United States",
    events: 9,
    status: "Active",
    joined: "2026-11-14",
  },
];
export const PAGE_SIZE = 5;

// Local demonstration data. Production records must come from the API.
export const INITIAL_EVENTS = [
  { id: 'EVT-001', name: 'Cebu Technology Summit', organizer: 'Reyes Events', category: 'Technology', venue: 'Cebu City', date: '2026-12-12', registered: 245, capacity: 300, status: 'Published' },
  { id: 'EVT-002', name: 'Creative Connections', organizer: 'Maya Creative Studio', category: 'Networking', venue: 'Mandaue City', date: '2026-12-18', registered: 120, capacity: 200, status: 'Published' },
  { id: 'EVT-003', name: 'Design Beyond Boundaries', organizer: 'Gather Studio', category: 'Workshop', venue: 'Singapore', date: '2026-11-24', registered: 85, capacity: 100, status: 'Completed' },
  { id: 'EVT-004', name: 'Community Music Festival', organizer: 'Morgan Experiences', category: 'Entertainment', venue: 'Sydney', date: '2026-12-28', registered: 0, capacity: 500, status: 'Draft' },
  { id: 'EVT-005', name: 'Youth Leadership Conference', organizer: 'Cruz Productions', category: 'Education', venue: 'Cebu City', date: '2026-12-05', registered: 0, capacity: 150, status: 'Cancelled' },
  { id: 'EVT-006', name: 'Founders Meetup', organizer: 'Open House Events', category: 'Business', venue: 'New York', date: '2026-12-20', registered: 68, capacity: 100, status: 'Published' },
];

export const INITIAL_REPORTS = [
  { id: 'RPT-001', subject: 'Inconsistent venue information', organizerId: 1, target: 'Cebu Technology Summit', reportedBy: 'Isabel Santos', reason: 'The published venue information is inconsistent.', priority: 'Medium', date: '2026-11-28', status: 'Pending', notes: '' },
  { id: 'RPT-002', subject: 'Account verification request', organizerId: 2, target: 'Maya Creative Studio', reportedBy: 'Marcus Tan', reason: 'Account information requires verification.', priority: 'High', date: '2026-11-29', status: 'Under review', notes: '' },
  { id: 'RPT-003', subject: 'Duplicate event listing', organizerId: 2, target: 'Creative Connections', reportedBy: 'Andrea Reyes', reason: 'Duplicate listings were reported.', priority: 'Low', date: '2026-11-25', status: 'Resolved', notes: 'Sample review completed.' },
];

export const INITIAL_SETTINGS = {
  organizerRegistration: true,
  attendeeRegistration: true,
  eventPublication: true,
  accountNotifications: true,
  timezone: 'Asia/Manila',
};

// One navigation registry for sidebar and breadcrumb.
export const ADMIN_NAVIGATION = [
  { label: "Workspace", items: [
    { id: "overview", label: "Dashboard", icon: "LayoutDashboard" },
    { id: "organizers", label: "Organizers", icon: "Users" },
    { id: "events", label: "Events", icon: "CalendarDays" },
  ] },
  { label: "Platform management", items: [
    { id: "moderation", label: "Moderation", icon: "ShieldAlert" },
    { id: "auditLogs", label: "Audit logs", icon: "ClipboardList" },
  ] },
  { label: "System", items: [{ id: "settings", label: "Settings", icon: "Settings" }] },
];

export const ADMIN_PAGE_LABELS = {
  ...Object.fromEntries(ADMIN_NAVIGATION.flatMap(group => group.items.map(item => [item.id, item.label]))),
  profile: "My Profile",
};

export const DEMO_ACCOUNT = { id: "demo-admin", name: "Administrator", email: "admin@kitakit.example", role: "admin", avatar: null };
export const DEFAULT_PROFILE = { ...DEMO_ACCOUNT, role: "Platform manager" };

export const ACCOUNT_REASONS = ["Platform policy violation", "Confirmed fraudulent activity", "Account security concern", "Organizer request", "Spam or platform misuse", "Other"];
