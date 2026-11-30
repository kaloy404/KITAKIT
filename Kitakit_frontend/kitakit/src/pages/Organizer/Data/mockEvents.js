
export const initialEvents = [
  {
    id: 1,
    name: "Cebu Tech Summit",
    category: "Technology Conference",
    date: "2026-11-21",
    venue: "Cebu City",
    registered: 248,
    confirmed: 220,
    checkedIn: 180,
    capacity: 300,
    revenue: 24800,
    type: "Paid",
    status: "Completed",

    activity: [20, 28, 35, 31, 42, 50, 42],
    confirmedActivity: [17, 24, 30, 28, 38, 45, 38],
  },
  {
    id: 2,
    name: "Design Forward 2026",
    category: "Creative Workshop",
    date: "2026-11-24",
    venue: "Mandaue City",
    registered: 126,
    confirmed: 112,
    checkedIn: 82,
    capacity: 200,
    revenue: 0,
    type: "Free",
    status: "Completed",

    activity: [12, 15, 20, 14, 21, 24, 20],
    confirmedActivity: [10, 13, 18, 13, 19, 22, 17],
  },
  {
    id: 3,
    name: "Student Leadership Forum",
    category: "Educational Event",
    date: "2026-12-18",
    venue: "Cebu City",
    registered: 54,
    confirmed: 54,
    checkedIn: 0,
    capacity: 150,
    revenue: 0,
    type: "Free",
    status: "Published",

    activity: [4, 6, 8, 7, 9, 11, 9],
    confirmedActivity: [4, 6, 8, 7, 9, 11, 9],
  },
  {
    id: 4,
    name: "Creative Leaders Meetup",
    category: "Networking Event",
    date: "2026-12-22",
    venue: "Cebu City",
    registered: 0,
    confirmed: 0,
    checkedIn: 0,
    capacity: 100,
    revenue: 0,
    type: "Free",
    status: "Draft",

    activity: [0, 0, 0, 0, 0, 0, 0],
    confirmedActivity: [0, 0, 0, 0, 0, 0, 0],
  },
];

export const activityDays = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
];

export const formatNumber = (value) =>
  new Intl.NumberFormat("en-PH").format(value);

export const formatMoney = (value) =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 0,
  }).format(value);

export const formatDate = (value) =>
  new Date(`${value}T12:00:00`).toLocaleDateString(
    "en-PH",
    {
      month: "short",
      day: "numeric",
      year: "numeric",
    }
  );
