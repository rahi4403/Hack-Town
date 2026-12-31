/* ==========================================================================
   HACKVERSE TOWN — Single Source of Truth for Events & Winners
   Edit `winner` here to publish permanently:
     winner: {
       teamName: "Team Name",
       githubUrl: "https://github.com/username/repo"
     }
   Leave `winner: null` to show the empty state + "+ Add Winner" button.
   Winners added/edited in the UI are also saved in localStorage automatically.
   ========================================================================== */

window.EVENTS_DATA = [
  {
    id: "openverse-national-hackathon",
    title: "OpenVerse National Hackathon",
    category: "past",
    featured: true,
    badgeClass: "status-completed",
    badgeText: "COMPLETED • NATIONAL HACKATHON",
    partnerPill: "In collaboration with React Kolkata",
    description:
      "Our flagship national-level hackathon bringing together student innovators, designers, and developers across India to ideate, build working prototypes, and pitch live before industry judges.",
    actionType: "link",
    actionLabel: "VIEW ON UNSTOP",
    actionUrl: "https://unstop.com/p/openverse-national-hackathon-hack-community-1801277",
    winner: null,
  },
  {
    id: "next-build-sprint",
    title: "Coming Soon — Next Build Sprint",
    category: "upcoming",
    featured: false,
    badgeClass: "status-upcoming",
    badgeText: "UPCOMING • LIVE SPRINT",
    partnerPill: null,
    description:
      "A fast-paced, mentorship-driven live coding sprint crafted for builders who love shipping prototypes against the clock. Dates and problem statements dropping soon.",
    actionType: "modal",
    actionLabel: "Get Notified →",
    actionModal: "contact",
    actionSubject: "Join the Community",
    winner: null,
  },
  {
    id: "season-2-flagship",
    title: "Season 2 Flagship Hackathon (TBD)",
    category: "upcoming",
    featured: false,
    badgeClass: "status-upcoming",
    badgeText: "TEASER • FLAGSHIP",
    partnerPill: null,
    description:
      "Bigger tracks, sharper problem statements, and national community energy. Stay tuned as we announce Season 2 partners, prizes, and registration timelines.",
    actionType: "modal",
    actionLabel: "Sponsor / Partner →",
    actionModal: "partners",
    actionSubject: null,
    winner: null,
  },
];
