import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gallery } from "@openpresentation/gallery";
import { galleryIconSets } from "@openpresentation/gallery/icon-sets";
import { embed, embedIcons, ensureIcons, validate } from "../packages/javascript/dist/index.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const examplesRoot = path.join(repoRoot, "examples", "gallery");
const catalogRoot = path.join(repoRoot, "packages", "gallery", "catalog");

const schemaId = "https://openpresentation.org/schema/opf/v1";

const scenarioSpecs = [
  ["industries", "Ambulatory Access Recovery Plan", "Northstar Care Network", "Healthcare operations", "Reduce missed appointments while protecting clinician capacity"],
  ["industries", "Branch Modernization Investment Case", "Harborline Bank", "Financial services", "Prioritize digital branch upgrades by customer value and risk"],
  ["industries", "Cold Chain Waste Reduction Review", "Greenbasket Markets", "Retail grocery", "Cut shrink across produce and prepared foods without hurting freshness"],
  ["industries", "Robotics Quality Escape Briefing", "Axis Forge Robotics", "Advanced manufacturing", "Lower rework on the actuator line before the seasonal volume ramp"],
  ["industries", "Grid Resilience Capital Plan", "HelioGrid Utilities", "Energy utilities", "Approve the substation hardening program for the next budget cycle"],
  ["industries", "Streaming Churn Winback Strategy", "Signalhouse Media", "Media and entertainment", "Reverse premium subscriber churn with better lifecycle moments"],
  ["industries", "Port Dwell Time Improvement Plan", "Bluewater Logistics", "Ports and logistics", "Reduce container dwell time through scheduling and yard visibility"],
  ["industries", "Water Stewardship Grower Brief", "Sunfield Cooperative", "Agriculture", "Align growers on irrigation telemetry and drought response"],
  ["industries", "Boutique Hotel Revenue Recovery", "Harbor & Loom Hotels", "Hospitality", "Recover weekday occupancy through segmented offers and events"],
  ["industries", "Mixed Use Leasing Pipeline Review", "Cedarwell Properties", "Commercial real estate", "Move anchor tenants from interest to signed letters of intent"],
  ["industries", "Rural Broadband Expansion Proposal", "MesaLink Fiber", "Telecommunications", "Secure local support for phase two broadband construction"],
  ["industries", "Claims Triage Operating Model", "Pinnacle Mutual", "Insurance", "Speed low-complexity claims while preserving adjuster judgment"],
  ["industries", "Trial Enrollment Rescue Plan", "Novara Therapeutics", "Pharmaceuticals", "Restore patient enrollment momentum across priority sites"],
  ["industries", "Satellite Maintenance Readiness Review", "Orbital Ridge Systems", "Aerospace", "Prepare fleet support teams for the next launch window"],
  ["industries", "Consulting Margin Recovery Plan", "North Pier Advisory", "Professional services", "Improve delivery margin without degrading client outcomes"],
  ["industries", "Drive Thru Throughput Playbook", "Tempo Burger Group", "Quick service restaurants", "Increase lunch peak capacity with staffing and menu simplification"],
  ["industries", "Battery Line Supplier Readiness", "Voltcrest Components", "Automotive supply", "Qualify suppliers for the new battery enclosure line"],
  ["industries", "Construction Safety Stand Down", "Keystone Build Partners", "Construction", "Reset field safety practices before tower crane installation"],
  ["industries", "Airline Disruption Recovery Review", "AeroVista Airlines", "Air travel", "Shorten recovery time after weather-driven network disruption"],
  ["industries", "Tailings Monitoring Investment Brief", "Copper Mesa Mining", "Mining", "Fund remote monitoring for high-priority containment sites"],
  ["industries", "Food Bank Distribution Capacity Plan", "Common Table Network", "Nonprofit food security", "Expand distribution throughput before the summer demand spike"],
  ["industries", "Managed Detection Market Update", "Sentinel Harbor Security", "Cybersecurity services", "Reposition managed detection for mid-market buyers"],
  ["industries", "Veterinary Staffing Stabilization", "Oaktrail Animal Health", "Veterinary care", "Balance appointment access with staff retention"],
  ["industries", "Fan Experience Operations Brief", "Summit Park Arena", "Sports venues", "Improve entry, concessions, and post-event transit flow"],
  ["industries", "Retail Launch Readiness Deck", "Bloom & Anchor Beauty", "Beauty retail", "Coordinate field teams for a national product launch"],

  ["business-functions", "Enterprise Account Expansion Plan", "AtlasWorks", "Sales", "Grow the strategic account through a measurable multi-threaded plan"],
  ["business-functions", "Demand Generation Campaign Brief", "Brightpath Analytics", "Marketing", "Launch an integrated campaign around the new benchmark report"],
  ["business-functions", "Product Roadmap Decision Review", "LatticeLane", "Product", "Decide which roadmap bets move into the second half build window"],
  ["business-functions", "Engineering Capacity Planning", "Relay Cloud", "Engineering", "Balance platform reliability work with customer-facing commitments"],
  ["business-functions", "S&OP Exception Review", "Cobalt Supply", "Operations", "Resolve demand and supply gaps before the monthly consensus call"],
  ["business-functions", "FY27 Budget Tradeoff Deck", "Morrow Labs", "Finance", "Align investment choices to margin and growth guardrails"],
  ["business-functions", "Onboarding Experience Redesign", "Kindred Systems", "Human resources", "Reduce new-hire time to productivity with clearer role paths"],
  ["business-functions", "Contract Cycle Time Brief", "Juniper Legal", "Legal operations", "Shorten commercial contract review while managing risk"],
  ["business-functions", "Identity Incident Executive Brief", "Sable Systems", "Security", "Explain incident response status and the residual risk plan"],
  ["business-functions", "Support Deflection Program", "Waypoint Apps", "Customer support", "Move repetitive questions into self-service without hurting CSAT"],
  ["business-functions", "Renewal Save Plan", "Evergreen CRM", "Customer success", "Recover at-risk renewals with executive sponsorship and value proof"],
  ["business-functions", "Supplier Risk Heatmap", "Ironwood Devices", "Procurement", "Prioritize second-source work for the highest-risk suppliers"],
  ["business-functions", "Strategy Offsite Pre-Read", "Northstar Studio", "Corporate strategy", "Focus leadership debate on the few choices that matter"],
  ["business-functions", "Model Governance Review", "ClearLake Data", "Analytics", "Approve controls for customer-facing predictive models"],
  ["business-functions", "Data Platform Migration Plan", "Fathom Retail", "Data engineering", "Move analytics workloads with minimal reporting disruption"],
  ["business-functions", "Employee Town Hall Run of Show", "Copperline Health", "Corporate communications", "Align leaders on narrative, timing, and live questions"],
  ["business-functions", "Partner Ecosystem Launch Kit", "Meridian Cloud", "Partnerships", "Help regional partners explain the new integration story"],
  ["business-functions", "Defect Escape Reduction Review", "Pioneer Instruments", "Quality assurance", "Reduce high-severity escapes through earlier verification"],
  ["business-functions", "Workplace Occupancy Reset", "SilverOak Group", "Facilities", "Right-size office services around actual hybrid usage"],
  ["business-functions", "Scope 3 Reporting Readiness", "Lumina Foods", "Sustainability", "Prepare supplier data collection for annual climate reporting"],
  ["business-functions", "Field Enablement Certification", "NimbleOps", "Training and enablement", "Certify sellers on the new value narrative before launch"],
  ["business-functions", "Revenue Forecast Inspection", "FoundryGrid", "Revenue operations", "Improve forecast quality by focusing on stage hygiene"],
  ["business-functions", "Pricing and Packaging Decision", "Northbeam Software", "Pricing", "Select the packaging move that improves conversion and expansion"],
  ["business-functions", "Compliance Readiness Review", "Tandem BioSystems", "Compliance", "Close audit evidence gaps before external assessment"],
  ["business-functions", "Investor Relations Update", "Asteria Robotics", "Investor relations", "Prepare the quarter narrative for public-market investors"],

  ["education", "District Literacy Acceleration Plan", "Riverbend Public Schools", "K-12 education", "Raise third-grade reading proficiency through targeted intervention"],
  ["education", "STEM Lab Funding Proposal", "Prairie Ridge High School", "K-12 education", "Secure funding for hands-on robotics and chemistry labs"],
  ["education", "Campus Energy Action Brief", "Lakeside University", "Higher education", "Reduce campus energy use without disrupting instruction"],
  ["education", "Online Program Launch Plan", "Western Coast College", "Higher education", "Launch a flexible certificate program for working adults"],
  ["education", "Advising Retention Review", "North Valley State", "Student success", "Improve first-year retention through proactive advising"],
  ["education", "Research Grant Pitch", "Center for Urban Oceans", "Research", "Win support for a cross-disciplinary coastal resilience study"],
  ["education", "Workforce Pathway Partnership", "Metro Technical College", "Community college", "Connect employer demand to short-cycle training capacity"],
  ["education", "Library Modernization Roadmap", "Easton University Library", "Academic library", "Shift the library from stacks-first to research-services-first"],
  ["education", "Athletics Budget Review", "Summit State Athletics", "College athletics", "Balance competitive goals with travel and facility constraints"],
  ["education", "Curriculum Approval Brief", "Oakbridge Faculty Senate", "Academic governance", "Approve a revised data ethics requirement"],
  ["education", "School Safety Preparedness Brief", "Granite Falls District", "School operations", "Clarify safety protocols before the fall semester"],
  ["education", "Special Education Services Plan", "Canyon Unified Schools", "Student services", "Improve evaluation timelines and family communication"],
  ["education", "Alumni Giving Campaign", "Redwood College Foundation", "Advancement", "Increase alumni participation through a class-year challenge"],
  ["education", "Student Mental Health Capacity Review", "Harbor City University", "Student affairs", "Expand counseling access through stepped-care delivery"],
  ["education", "Apprenticeship Partnership Deck", "Lakeview Tech Institute", "Workforce education", "Recruit employers into a paid apprenticeship consortium"],

  ["government", "Vaccination Outreach Briefing", "County Health Alliance", "Public health", "Increase booster uptake in neighborhoods with low access"],
  ["government", "Housing Zoning Council Brief", "City of Redwood Falls", "City government", "Prepare council to vote on mixed-income zoning changes"],
  ["government", "Transit Corridor Alternatives", "Metro Transit Authority", "Transportation", "Compare bus rapid transit options for the east corridor"],
  ["government", "Wildfire Evacuation Preparedness", "Pine County Emergency Management", "Emergency management", "Coordinate evacuation roles before fire season"],
  ["government", "Water Utility Capital Plan", "Lakehaven Water District", "Public utilities", "Approve staged replacement of high-risk mains"],
  ["government", "Digital Services Modernization", "State Service Office", "Digital government", "Improve permit experience through one-stop online services"],
  ["government", "Grant Equity Review", "Civic Arts Commission", "Grantmaking", "Make award decisions more transparent and accessible"],
  ["government", "Regulatory Risk Brief", "Regional Clean Air Board", "Regulators", "Align inspectors on risk-based compliance priorities"],
  ["government", "Court Backlog Reduction Plan", "County Court Administration", "Justice administration", "Reduce case backlog through calendar redesign"],
  ["government", "Police Training Program Update", "North Metro Police Academy", "Public safety", "Update scenario training around de-escalation and reporting"],
  ["government", "Parks Master Plan Workshop", "Greenway Parks Department", "Parks and recreation", "Gather resident input on park access and maintenance"],
  ["government", "Recycling Participation Campaign", "City Sanitation Bureau", "Sanitation", "Increase household recycling participation with clearer guidance"],
  ["government", "Workforce Reskilling Initiative", "State Workforce Board", "Workforce development", "Prepare displaced workers for regional growth sectors"],
  ["government", "Tax Portal Modernization", "Department of Revenue Services", "Tax administration", "Reduce filing friction and call center demand"],
  ["government", "Broadband Public Hearing Deck", "Rural Connectivity Office", "Public engagement", "Explain broadband route choices and resident impact"],

  ["presentation-types", "Seed Pitch for Climate Risk API", "Climara", "Seed pitch", "Raise a seed round for climate risk intelligence"],
  ["presentation-types", "Monthly Board Update", "North Pier Health", "Board update", "Give directors the concise operating picture and needed decisions"],
  ["presentation-types", "Customer QBR Renewal Deck", "Apex Support Cloud", "QBR", "Prove realized value and align on next-quarter expansion"],
  ["presentation-types", "Developer Conference Talk", "VectorTrail", "Conference talk", "Teach builders how to design observable agent workflows"],
  ["presentation-types", "Executive Workshop Facilitation", "Mosaic Strategy", "Workshop", "Guide leaders from issue framing to committed next steps"],
  ["presentation-types", "Data Incident Postmortem", "Granite ID", "Incident review", "Explain what happened and what changes prevent recurrence"],
  ["presentation-types", "Product Launch Narrative", "Kiteframe", "Product launch", "Coordinate launch story, proof, and field actions"],
  ["presentation-types", "Policy Briefing for Advisors", "Civic Futures Lab", "Policy briefing", "Frame tradeoffs for a pending legislative decision"],
  ["presentation-types", "Manager Training Deck", "PeopleCraft", "Training", "Teach managers a repeatable coaching conversation model"],
  ["presentation-types", "Research Findings Report", "Blue Ridge Institute", "Research report", "Turn survey results into decisions for program design"],

  ["international", "Japan Market Entry Readout", "Northstar Robotics Japan", "International expansion", "Localize sales motion and support model for Japan"],
  ["international", "India Rural Payments Pilot", "Sahyog Pay", "Financial inclusion", "Evaluate pilot results before expanding rural merchant coverage"],
  ["international", "Brazil Climate Adaptation Brief", "Instituto Verde Norte", "Climate adaptation", "Align municipal leaders on flood-readiness investments"],
  ["international", "German Works Council Update", "RheinWorks Mobility", "Labor relations", "Explain automation plans and worker safeguards clearly"],
  ["international", "Arabic Digital Services Brief", "Crescent Public Services", "Public services", "Present a service redesign for Arabic-first residents"],

  ["design-and-media", "Visual Brand System Sampler", "Framewell Studio", "Design system", "Demonstrate OPF design controls across a reusable brand system"],
  ["design-and-media", "Video Demo Sales Narrative", "SignalKit", "Sales demo", "Combine video proof and business case in a compact sales deck"],
  ["design-and-media", "Photo Essay Portfolio", "Urban Lens Collective", "Portfolio", "Tell a coherent civic story through image-heavy slides"],
  ["design-and-media", "Data Storytelling Atlas", "Civic Data Lab", "Data storytelling", "Show regional patterns with maps, charts, and concise interpretation"],
  ["design-and-media", "Kiosk Orientation Deck", "Northgate Museum", "Visitor orientation", "Prepare a self-running lobby deck with concise navigation cues"],
];

if (scenarioSpecs.length !== 100) {
  throw new Error(`Expected 100 scenario specs, found ${scenarioSpecs.length}`);
}

// The icons the pillars slides name are embedded with the deck's other records (only the icons a deck draws).
const ICON_SETS = galleryIconSets();

const catalogKinds = {
  audiences: "audiences",
  purposes: "purposes",
  tones: "tones",
};

function slug(value) {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Deprecated catalog records stay resolvable but are never picked for new examples.
async function loadCatalogIds(kind) {
  const entries = await readdir(path.join(catalogRoot, kind), { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => name.endsWith(".json") && name !== "index.json");
  const ids = [];
  for (const name of names) {
    const record = JSON.parse(await readFile(path.join(catalogRoot, kind, name), "utf8"));
    if (!record.deprecation) ids.push(name.replace(/\.json$/, ""));
  }
  return ids.sort((a, b) => a.localeCompare(b));
}

function pick(values, index, offset = 0) {
  return values[(index + offset) % values.length];
}

/** A choice that moves through the decks at its own pace, so two slots of one deck do not rise and fall together. */
function rot(values, index, pace = 1, offset = 0) {
  return values[(index * pace + offset) % values.length];
}

function orgDomain(name) {
  return `${slug(name)}.example`;
}

function lowerFirst(text) {
  return text[0].toLowerCase() + text.slice(1);
}

// DD-13: the decks follow the design standard (skills/opf-author/references/design-standard.md). A deck names one of the
// three wave 1 themes and a layout per slide and sets no other design key: no color, font, size, alignment, background,
// header or footer. The theme and the layout records draw the look.
const THEMES = ["studio", "night", "gazette"];

// Slides per deck. The standard's count rules are written for 8 to 14 slides; the short decks drop the agenda.
const LENGTHS = [10, 8, 9, 12, 8];

// ---------------------------------------------------------------------------------------------------------------------
// Content. Every deck is a fictional organization's operating review: where it stands, what it proposes and what it asks
// for. The words are written for OPF. A content slide draws at most 30 words (the standard's budget is 15 to 36). Figures
// are fictional and follow the deck's index, so two decks rarely show the same numbers.

/** The three parts of a deck, each with the line the agenda says about it. The divider opens the second part. */
const PARTS = [
  { parts: [["Where we stand", "Three numbers and one chart."], ["What we propose", "The changes, in order."], ["What we need", "One decision."]], divider: "Part two: the plan from here" },
  { parts: [["The situation", "The figures so far."], ["The plan", "What changes, and when."], ["The decision", "What we ask of you."]], divider: "Part two: what we will do" },
  { parts: [["What we measured", "The pilot in numbers."], ["What changes", "Three moves and their sequence."], ["What happens next", "The first step."]], divider: "Part two: three changes" },
  { parts: [["The problem", "What the data shows."], ["The approach", "How we fix it."], ["The ask", "One decision today."]], divider: "Part two: how we fix it" },
  { parts: [["The evidence", "Numbers from the first phase."], ["The options", "The plan we recommend."], ["The next steps", "Who does what."]], divider: "Part two: the choices in front of us" },
  { parts: [["Last quarter", "What the numbers say."], ["This quarter", "The work ahead."], ["Your call", "One decision."]], divider: "Part two: the work ahead" },
];

const PERIODS = ["spring review", "midyear review", "autumn planning round", "year-end review", "first-quarter readout", "second-half plan"];
const AGENDA_TITLES = ["Today", "Three parts", "What we will cover", "In the next twenty minutes"];
const STATEMENT_LEADS = ["One goal this cycle: ", "Everything here serves one aim: ", "The job in one line: "];

const QUOTE_TITLES = ["In their words", "A voice from the pilot", "What we heard"];
const QUOTES = [
  ["We stopped arguing about the numbers once everyone could see the same ones.", "Site lead, pilot group"],
  ["The new routine takes ten minutes, and it saves me most of a morning.", "Team supervisor, first pilot site"],
  ["I finally know who decides, and by when.", "Program manager"],
  ["Give us one owner and one measure, and we will do the rest.", "Frontline team, kickoff workshop"],
  ["The pilot did not add work. It took away the work nobody wanted.", "Operations analyst"],
  ["For the first time, the weekly review ends with a decision.", "Steering group member"],
];

const CLOSING_TITLES = ["Approve the next milestone", "Name one owner this week", "Fund the pilot, then decide", "Back the plan through autumn", "Say yes to phase one", "Let us start with two sites"];
const CLOSING_LINES = ["We return with results in ninety days.", "A named owner can start on Monday.", "The first review is six weeks after approval.", "Two sites are ready to begin next month."];

/** Sixteen fictional measures. A metric's value is the figure alone, with at most a symbol; the unit word is in the label. */
const MEASURES = [
  (i) => ({ value: `${18 + ((i * 7) % 23)}%`, label: "Shorter cycle time", description: "Against last year" }),
  (i) => ({ value: `${3 + ((i * 5) % 9)}.${i % 10}`, label: "Days saved per case" }),
  (i) => ({ value: `${80 + ((i * 3) % 18)}%`, label: "Teams on the new routine" }),
  (i) => ({ value: `$${(1 + (i % 8) * 0.3).toFixed(1)}M`, label: "Savings found so far" }),
  (i) => ({ value: `${6 + ((i * 5) % 19)}`, label: "Sites in the pilot" }),
  (i) => ({ value: `${70 + ((i * 7) % 27)}%`, label: "Weekly targets met" }),
  (i) => ({ value: `${(1.6 + (i % 9) * 0.2).toFixed(1)}x`, label: "Return on phase one" }),
  (i) => ({ value: `${21 + ((i * 11) % 40)}`, label: "Days to the first result" }),
  (i) => ({ value: (1200 + ((i * 137) % 2400)).toLocaleString("en-US"), label: "Cases handled in the pilot" }),
  (i) => ({ value: `${12 + ((i * 3) % 21)}%`, label: "Lower cost per case" }),
  (i) => ({ value: `${66 + ((i * 7) % 30)}`, label: "Satisfaction score", description: `Up from ${54 + ((i * 7) % 30)}` }),
  (i) => ({ value: `${2 + (i % 5)}`, label: "Open risks", description: `Down from ${9 + (i % 4)}` }),
  (i) => ({ value: `${24 + ((i * 5) % 30)}%`, label: "Less rework" }),
  (i) => ({ value: `${70 + ((i * 9) % 25)}%`, label: "Adoption after sixty days" }),
  (i) => ({ value: `${8 + ((i * 3) % 22)}`, label: "Bottlenecks removed" }),
  (i) => ({ value: `${95 + (i % 5)}%`, label: "Records complete" }),
];

/** Three different measures; `set` gives a second figures slide of the same deck three others. */
function measures(i, set = 0) {
  return [0, 5, 10].map((step) => MEASURES[(i * 3 + step + set * 2) % MEASURES.length](i));
}

const FIGURE_TITLES = {
  numbers: ["The first phase in three numbers", "Where we stand in three numbers", "Three numbers from the pilot", "What ninety days produced"],
  metrics: ["Three measures moved", "The pilot paid for itself", "Results after one quarter", "Progress since the last review"],
  scorecard: ["Three targets, tracked weekly", "The scorecard after one quarter"],
  "metrics-beside": [["What the pilot showed", "Three measures over one quarter."], ["Early results", "From the first two sites."]],
};
const SCORECARD_TARGETS = ["Target met", "Ahead of target", "Close to target"];

// Charts say one thing: the title states it, the data is built so that it is true for every deck, and the note beside the
// chart (chart-beside) says why it matters. Two series is the usual chart: the one that matters and the one it is compared
// with.
const CHARTS = [
  (i) => {
    const base = 40 + ((i * 7) % 30);
    return {
      title: "The gain widens every quarter",
      note: "This year leads in every quarter, and the gap keeps growing.",
      chart: {
        type: "column",
        data: { columns: ["Quarter", "Last year", "This year"], rows: ["Q1", "Q2", "Q3", "Q4"].map((quarter, n) => [quarter, base + n * 3, base + n * 3 + 4 + n * 5]) },
        highlight: { series: ["This year"] },
        alt: "Columns for four quarters, last year and this year. This year is higher in every quarter and the gap grows from the first quarter to the fourth.",
      },
    };
  },
  (i) => {
    const plan = 50 + ((i * 5) % 20);
    return {
      title: "Results passed the plan in April",
      note: "A slow start, then three straight months above plan.",
      chart: {
        type: "line",
        data: { columns: ["Month", "Plan", "Actual"], rows: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((month, n) => [month, plan + n * 4, plan + n * 4 + [-9, -6, -2, 3, 7, 11][n]]) },
        highlight: { series: ["Actual"] },
        alt: "Two lines from January to June, plan and actual. Actual starts below plan, crosses it in April and ends well above it in June.",
      },
    };
  },
  (i) => {
    const before = [14, 11, 19, 12].map((days, n) => days + ((i + n) % 4));
    return {
      title: "Every site got faster",
      note: "Days per case fell everywhere. Central, once the slowest, improved the most.",
      chart: {
        type: "bar",
        data: { columns: ["Site", "Before", "After"], rows: ["North", "Harbor", "Central", "Valley"].map((site, n) => [site, before[n], before[n] - [4, 3, 9, 3][n]]) },
        highlight: { series: ["After"] },
        alt: "Bars for four sites, days per case before and after the change. Every site is lower after; Central falls the most.",
      },
    };
  },
  (i) => {
    const planned = 60 + ((i * 3) % 15);
    return {
      title: "Unplanned work is shrinking",
      note: "Unplanned work fell every quarter. That is time handed back to the teams.",
      chart: {
        type: "stacked-column",
        data: { columns: ["Quarter", "Planned work", "Unplanned work"], rows: ["Q1", "Q2", "Q3", "Q4"].map((quarter, n) => [quarter, planned + (n % 2), 34 - n * 7 + (i % 3)]) },
        highlight: { series: ["Unplanned work"] },
        alt: "Stacked columns for four quarters. Planned work stays level and unplanned work shrinks in every quarter.",
      },
    };
  },
  (i) => {
    const pilot = 52 + ((i * 3) % 12);
    return {
      title: "The pilot group pulled away",
      note: "Both groups started level. The pilot group is still climbing.",
      chart: {
        type: "line-with-markers",
        data: { columns: ["Week", "Other sites", "Pilot group"], rows: [1, 2, 3, 4, 5, 6, 7, 8].map((week, n) => [`${week}`, pilot + (n % 3), pilot + n * 4]) },
        highlight: { series: ["Pilot group"] },
        alt: "Two lines over eight weeks. The other sites stay level; the pilot group starts at the same value and rises every week.",
      },
    };
  },
  (i) => {
    const first = 46 + (i % 8);
    return {
      title: "One step causes half the delay",
      note: "Handoffs cause about half of all waiting. Fix them first.",
      chart: {
        type: "bar",
        data: { columns: ["Step", "Share of waiting time"], rows: [["Handoffs", first], ["Approvals", 24], ["Rework", 100 - first - 24 - 9], ["Other", 9]] },
        highlight: { categories: ["Handoffs"] },
        alt: "Bars for four steps by share of waiting time. Handoffs are about half; approvals, rework and other steps share the rest.",
      },
    };
  },
];

const TABLES = [
  () => ({
    title: "Three options, one recommendation",
    table: { columns: ["Option", "Cost", "First result"], rows: [["Hold the current course", "Lowest", "None"], ["Pilot at two sites", "Moderate", "One quarter"], ["Roll out everywhere", "Highest", "Three quarters"]] },
  }),
  () => ({
    title: "Four workstreams, one at risk",
    table: { columns: ["Workstream", "Owner", "Status"], rows: [["Data and reporting", "Analytics", "On track"], ["Field adoption", "Operations", "On track"], ["Training", "People team", "Watch"], ["Supplier contracts", "Procurement", "At risk"]] },
  }),
  (i) => ({
    title: "Where the budget goes",
    table: { columns: ["Phase", "Cost", "Paid from"], rows: [["Pilot", `$${120 + (i % 7) * 20}K`, "This year's budget"], ["Rollout", `$${480 + (i % 9) * 40}K`, "Next year's plan"], ["Steady state", `$${60 + (i % 5) * 10}K a year`, "Operating budget"]] },
  }),
  () => ({
    title: "Three risks, three answers",
    table: { columns: ["Risk", "Chance", "Response"], rows: [["Slow adoption", "Medium", "Weekly coaching on site"], ["Data gaps", "High", "One shared definition"], ["Staff turnover", "Low", "Two people per role"]] },
  }),
  () => ({
    title: "What each site gets",
    table: { columns: ["Site", "Starts", "Support"], rows: [["North", "March", "Two coaches"], ["Harbor", "April", "One coach"], ["Central", "June", "Shared team"], ["Valley", "September", "Shared team"]] },
  }),
];

const TABLES_BESIDE = [
  {
    title: "Who decides what",
    table: { columns: ["Decision", "Owner"], rows: [["Budget", "Finance lead"], ["Staffing", "Site managers"], ["Timing", "Program office"]] },
    note: "Every decision has one owner. Anything else goes to the steering group.",
  },
  {
    title: "Three sites go first",
    table: { columns: ["Site", "Start"], rows: [["North", "March"], ["Harbor", "April"], ["Central", "June"]] },
    note: "They volunteered, and together they cover a third of all cases.",
  },
];

const COMPARISONS = [
  { title: "Before and after the change", first: "Before\nRequests wait for a weekly meeting.", second: "After\nOne queue, answered within two days.", aside: "Same team, same tools, a different rhythm." },
  { title: "Two ways to start", first: "Two sites\nLow cost, a clean baseline, one quarter.", second: "Every site\nWider reach, harder to compare, three quarters.", aside: "We recommend two sites first." },
];

const MATRICES = [
  { title: "Four ways to run the rollout", list: ["Small and fast", "Small and slow", "Broad and fast", "Broad and slow"] },
  { title: "Where each request belongs", list: ["Urgent and simple", "Urgent and complex", "Routine and simple", "Routine and complex"] },
];

const FAQS = [
  { title: "What people ask first", list: [["Who takes part?", "Two sites, about sixty people."], ["How long is it?", "One quarter, baseline included."], ["What happens after?", "We review before any rollout."]] },
  { title: "Three fair questions", list: [["Does this add work?", "Ten minutes a week."], ["Who sees the numbers?", "Everyone, on one page."], ["Can a site opt out?", "Yes, after the first review."]] },
];

const LISTS = [
  { title: "What we will stop doing", list: ["Reports nobody reads", "Approvals with three signatures", "Meetings without a decision", "Tracking the same number twice"] },
  { title: "Conditions for the rollout", list: ["A named owner at every site", "Two weeks of baseline data", "Training done before the start date", "A review after thirty days"] },
];

const LISTS_BESIDE = [
  { title: "What teams asked for", subtitle: "From forty interviews.", list: [["One place to look", "Status lives in five tools."], ["Fewer handoffs", "Each one adds about a day."], ["Clear owners", "Nobody knows who decides."]] },
  { title: "What we learned", subtitle: "From the pilot.", list: [["Start with a baseline", "It made every later result comparable."], ["Review every week", "Short reviews caught problems early."], ["Name one owner", "Decisions moved faster."]] },
  { title: "What stays the same", subtitle: "The plan protects three things.", list: [["Service hours", "No site closes earlier."], ["Team structure", "Reporting lines do not move."], ["Local judgment", "Leads can still say no."]] },
];

/** Three cards with one icon each (one icon set, on this one kind of slide). */
const PILLARS = [
  { title: "Three changes we propose", list: [["target", "One measure", "Every team tracks the same number."], ["users", "One owner", "Each decision has one accountable lead."], ["calendar-check", "One rhythm", "A short review, every week."]] },
  { title: "What the plan rests on", list: [["database", "Shared data", "One definition for every measure."], ["graduation-cap", "Trained teams", "Two people per role, everywhere."], ["shield-check", "Clear guardrails", "Limits agreed before the rollout starts."]] },
  { title: "Three workstreams", list: [["route", "Simpler process", "Fewer handoffs between request and answer."], ["wrench", "Fewer tools", "One queue replaces five trackers."], ["message-circle", "Coached teams", "Help on site for six weeks."]] },
  { title: "Where the gains come from", list: [["timer", "Faster answers", "Requests answered in days, not weeks."], ["coins", "Lower cost", "Less rework and fewer repeat visits."], ["handshake", "More trust", "People see what happens to their request."]] },
  { title: "What each team commits to", list: [["flag", "Commit time", "A lead and one hour a week."], ["eye", "Share numbers", "Report them, even when they dip."], ["repeat", "Improve weekly", "Change one thing after every review."]] },
];

const PROCESSES = [
  { title: "Four steps to the first result", steps: [["Baseline", "Two weeks of numbers."], ["Pilot", "Two sites, one routine."], ["Review", "Compare with the baseline."], ["Decide", "Scale, adjust or stop."]] },
  { title: "How a request moves now", steps: [["Log", "Every request enters one queue."], ["Sort", "Urgent items surface first."], ["Answer", "An owner replies in two days."], ["Close", "The requester confirms."]] },
  { title: "Three steps for every site", steps: [["Prepare", "Name a lead, gather baseline data."], ["Launch", "Run the routine for six weeks."], ["Hand over", "The site owns its review."]] },
];

const TIMELINES = [
  { title: "Four dates to full rollout", events: [["March", "Pilot starts"], ["June", "First review"], ["September", "Rollout begins"], ["December", "All sites live"]] },
  { title: "The next twelve months", events: [["Q1", "Baseline and pilot"], ["Q2", "Review and decision"], ["Q3", "Rollout to all sites"], ["Q4", "Handover to operations"]] },
  { title: "From approval to first result", events: [["Week 1", "Owner named"], ["Week 3", "Baseline complete"], ["Week 6", "Pilot running"], ["Week 12", "First results"]] },
];

// Three stages stay on one row; a fourth chevron wraps the row into two.
const CHEVRONS = [
  { title: "Three stages to full rollout", list: ["Baseline", "Pilot", "Scale"] },
  { title: "From request to answer in three stages", list: ["Log", "Answer", "Close"] },
];
const VERTICAL_PROCESSES = [
  { title: "How a site joins", list: ["Nominate a lead", "Train the team", "Start the routine"] },
  { title: "How a decision is made", list: ["The site proposes", "The owner decides", "The group reviews"] },
];
const CYCLES = [
  { title: "How each round feeds the next", list: ["Plan the round", "Run the pilot", "Measure the result", "Adjust the plan"] },
  { title: "The weekly rhythm", list: ["Collect the number", "Review it together", "Agree one change", "Try it for a week"] },
];

// ---------------------------------------------------------------------------------------------------------------------
// Slides. One function per kind of slide; each returns a slide that names its layout and carries only content.

const labelled = (items) => items.map(([text, description]) => ({ text, description }));

function arrangement({ title, list: items }) {
  return { title, blocks: [{ region: "body", list: items }] };
}

const SLIDES = {
  cover: ({ spec, i }) => ({
    id: "cover",
    layout: "cover",
    title: spec.title,
    subtitle: `${spec.org}, ${pick(PERIODS, i)}`,
    notes: `Open by naming the decision: ${lowerFirst(spec.outcome)}.`,
  }),
  agenda: ({ i, parts }) => ({ id: "agenda", layout: "agenda", title: rot(AGENDA_TITLES, i, 3), blocks: [{ region: "body", list: labelled(parts.parts) }] }),
  statement: ({ spec, i }) => ({ id: "message", layout: "statement", title: `${rot(STATEMENT_LEADS, i, 2)}${lowerFirst(spec.outcome)}.` }),
  quote: ({ i }) => {
    const [text, attribution] = rot(QUOTES, i, 5);
    return { id: "voice", layout: "quote", title: rot(QUOTE_TITLES, i, 1), blocks: [{ region: "body", quote: { text, attribution } }] };
  },
  section: ({ parts }) => ({ id: "part-two", layout: "section", title: parts.parts[1][0], subtitle: parts.divider }),
  closing: ({ spec, i }) => ({
    id: "closing",
    layout: "closing",
    title: rot(CLOSING_TITLES, i, 5),
    blocks: [{ region: "body", text: `${rot(CLOSING_LINES, i, 3)}\nhello@${orgDomain(spec.org)}` }],
  }),

  numbers: ({ i }, set) => ({ id: "numbers", layout: "numbers", title: rot(FIGURE_TITLES.numbers, i, 3), blocks: measures(i, set).map((metric) => ({ region: "body", metric })) }),
  metrics: ({ i }, set) => ({ id: "measures", layout: "metrics", title: rot(FIGURE_TITLES.metrics, i, 3), blocks: measures(i, set).map((metric) => ({ region: "body", metric })) }),
  scorecard: ({ i }, set) => ({
    id: "scorecard",
    layout: "scorecard",
    title: rot(FIGURE_TITLES.scorecard, i, 1),
    blocks: measures(i, set).map((metric, n) => ({ region: "body", metric: { ...metric, description: pick(SCORECARD_TARGETS, i, n) } })),
  }),
  "metrics-beside": ({ i }, set) => {
    const [title, subtitle] = rot(FIGURE_TITLES["metrics-beside"], i, 1);
    return { id: "results", layout: "metrics-beside", title, subtitle, blocks: measures(i, set).map(({ value, label }) => ({ region: "body", metric: { value, label } })) };
  },

  "chart-beside": ({ i }, set) => {
    const { title, note, chart } = rot(CHARTS, i, 5, set * 3)(i);
    return { id: set ? "second-chart" : "chart", layout: "chart-beside", title, blocks: [{ chart }, { text: note }], notes: "Say the title, then point at the highlighted marks." };
  },
  chart: ({ i }, set) => {
    const { title, chart } = rot(CHARTS, i, 5, set * 3)(i);
    return { id: set ? "second-chart" : "chart", layout: "chart", title, blocks: [{ region: "body", chart }] };
  },

  table: ({ i }) => {
    const { title, table } = rot(TABLES, i, 3)(i);
    return { id: "table", layout: "table", title, blocks: [{ region: "body", table }] };
  },
  "table-beside": ({ i }) => {
    const { title, table, note } = rot(TABLES_BESIDE, i, 1);
    return { id: "table", layout: "table-beside", title, blocks: [{ region: "body", table }, { region: "aside", text: note }] };
  },
  comparison: ({ i }) => {
    const { title, first, second, aside } = rot(COMPARISONS, i, 1);
    return { id: "comparison", layout: "comparison", title, blocks: [{ region: "first", text: first }, { region: "second", text: second }, { region: "aside", text: aside }] };
  },
  matrix: ({ i }) => ({ id: "matrix", layout: "matrix", ...arrangement(rot(MATRICES, i, 1)) }),
  faq: ({ i }) => {
    const { title, list: items } = rot(FAQS, i, 1);
    return { id: "questions", layout: "faq", title, blocks: items.map((item) => ({ region: "body", list: labelled([item]) })) };
  },
  list: ({ i }) => ({ id: "list", layout: "list", ...arrangement(rot(LISTS, i, 1)) }),
  "list-beside": ({ i }) => {
    const { title, subtitle, list: items } = rot(LISTS_BESIDE, i, 1);
    return { id: "findings", layout: "list-beside", title, subtitle, blocks: [{ region: "body", list: labelled(items) }] };
  },

  pillars: ({ i }) => {
    const { title, list: items } = rot(PILLARS, i, 3);
    return { id: "pillars", layout: "pillars", title, blocks: items.map(([icon, text, description]) => ({ list: [{ text, description, icon: `lucide:${icon}` }] })) };
  },
  process: ({ i }) => {
    const { title, steps } = rot(PROCESSES, i, 2);
    return { id: "steps", layout: "process", title, blocks: steps.map(([text, description], n) => ({ list: [{ text, description, start: n + 1 }], numbering: "numbers" })) };
  },
  timeline: ({ i }) => {
    const { title, events } = rot(TIMELINES, i, 2);
    return { id: "dates", layout: "timeline", title, blocks: [{ timeline: { events: events.map(([when, what]) => ({ when, what })) } }] };
  },
  chevrons: ({ i }) => ({ id: "stages", layout: "chevrons", ...arrangement(rot(CHEVRONS, i, 1)) }),
  "vertical-process": ({ i }) => ({ id: "steps", layout: "vertical-process", ...arrangement(rot(VERTICAL_PROCESSES, i, 1)) }),
  cycle: ({ i }) => ({ id: "loop", layout: "cycle", ...arrangement(rot(CYCLES, i, 1)) }),
};

// The slots of a deck. Each takes its layout from its own list at its own pace, so the decks differ in every slot.
const FIGURES = ["numbers", "metrics", "numbers", "scorecard"];
const CHART_LAYOUTS = ["chart-beside", "chart-beside", "chart-beside", "chart"];
const DETAILS = ["table", "comparison", "table-beside", "matrix", "faq", "list", "table"];
const SEQUENCES = ["process", "timeline", "chevrons", "timeline", "vertical-process", "process", "cycle"];
const BESIDES = ["list-beside", "metrics-beside"];

/**
 * The slides of deck `i`, by the standard's count rules: a cover, one divider and a closing on the theme's deep and accent
 * grounds; one statement or one quote; never more than four content slides in a row; no layout twice in a row. A deck with
 * an even index states its message at the start, one with an odd index lets a voice from the field speak in the plan.
 * An entry is a slide kind, or [kind, set] for the second slide of that kind in the deck.
 */
function playbook(i) {
  const n = pick(LENGTHS, i);
  const early = i % 2 === 0;
  const detail = rot(DETAILS, i, 3, 2);
  const opening = ["cover", ...(n >= 9 ? ["agenda"] : []), ...(early ? ["statement"] : [])];
  const chart = rot(CHART_LAYOUTS, i, 3, 1);
  const evidence = [rot(FIGURES, i, 3), chart];
  const plan = ["pillars", ...(early ? [] : ["quote"]), rot(SEQUENCES, i, 5)];
  if (n === 10) (early ? plan : evidence).push(detail);
  if (n === 12) {
    evidence.push(detail);
    // The one slide whose heading stands beside its content, and a second look at the data in the other chart layout.
    plan.push([rot(BESIDES, i, 1), 1], [chart === "chart" ? "chart-beside" : "chart", 1]);
  }
  return [...opening, ...evidence, "section", ...plan, "closing"];
}

const NOT_DRAWN = new Set(["id", "layout", "notes", "alt", "icon", "type", "region", "numbering", "highlight", "format"]);
const ROLE_LAYOUTS = new Set(["cover", "section", "statement", "quote", "closing"]);

/** The words a slide draws: its title, subtitle, texts, labels, descriptions, table cells and a chart's series and category names. */
function drawnWords(value, key) {
  if (NOT_DRAWN.has(key)) return 0;
  if (typeof value === "string") return value.split(/s+/).filter(Boolean).length;
  if (Array.isArray(value)) return value.reduce((sum, entry) => sum + drawnWords(entry), 0);
  if (value && typeof value === "object") return Object.entries(value).reduce((sum, [name, entry]) => sum + drawnWords(entry, name), 0);
  return 0;
}

function slidesFor(spec, i) {
  const context = { spec, i, parts: rot(PARTS, i, 5) };
  const slides = playbook(i).map((entry) => {
    const [kind, set] = Array.isArray(entry) ? entry : [entry, 0];
    return SLIDES[kind](context, set);
  });
  for (const [n, slide] of slides.entries()) {
    const words = drawnWords(slide);
    if (!ROLE_LAYOUTS.has(slide.layout) && words > 30) throw new Error(`${spec.title}: slide ${n + 1} (${slide.layout}) draws ${words} words; a content slide draws at most 30`);
    if (n && slide.layout === slides[n - 1].layout) throw new Error(`${spec.title}: layout "${slide.layout}" twice in a row (slides ${n} and ${n + 1})`);
  }
  return slides;
}

// The deck's language is the language of its text. Every generated deck is written in English, so the international
// scenarios name English as used in their region (en-JP, en-IN, en-BR, en-DE, en-AE). The technical fixtures carry the
// decks in other languages and scripts (multilingual-slides, language-and-writing, localized-timeline, shape-overlays-rtl).
function languageFor(spec) {
  const specific = [
    ["Japan", "en-JP"],
    ["India", "en-IN"],
    ["Brazil", "en-BR"],
    ["German", "en-DE"],
    ["Arabic", "en-AE"],
  ].find(([needle]) => spec.title.includes(needle));
  return specific ? specific[1] : "en-US";
}

function deckFor(rawSpec, index, catalogs) {
  const [folder, title, org, area, outcome] = rawSpec;
  const spec = { folder, title, org, area, outcome };
  const theme = pick(THEMES, index);
  if (!catalogs.themes.includes(theme)) throw new Error(`The gallery catalog has no "${theme}" theme, which the example decks use.`);
  const slides = slidesFor(spec, index);
  const deck = {
    $schema: schemaId,
    name: title,
    description: `A fictional ${slides.length}-slide deck for ${org} (${area}) in the ${theme} theme. It names the theme and a layout per slide and sets no other design key.`,
    language: languageFor(spec),
    audience: [pick(catalogs.audiences, index)],
    purpose: pick(catalogs.purposes, index),
    // One deck in four refines its tone in place: the record's id with the deck's own voice cues.
    tone: index % 4 === 0 ? { id: pick(catalogs.tones, index), voiceCues: ["Make the decision visible.", "Use concrete operating language."] } : pick(catalogs.tones, index),
    organization: { id: slug(org).slice(0, 36), name: org, domain: orgDomain(org) },
    takeaway: outcome,
    design: { theme },
    slides,
    extensions: {
      example: {
        folder,
        scenario: slug(title),
        generatedBy: "scripts/generate-example-suite.mjs",
      },
    },
  };
  return { deck, folder, filename: `${slug(title)}.opf.json` };
}

const readme = `# OPF Example Gallery

This folder contains 100 generated example decks organized by scenario, and four hand-authored decks.

- \`industries/\`: vertical market and operating model examples.
- \`business-functions/\`: department and function-specific decks.
- \`education/\`: K-12, higher education, research, and workforce learning examples.
- \`government/\`: public-sector, civic, regulator, and public engagement examples.
- \`presentation-types/\`: common deck shapes such as pitches, QBRs, training, incident reviews, and reports.
- \`international/\`: region-specific examples. The generated ones are written in English and tagged with the English of their region (\`en-JP\`, \`en-IN\`, \`en-BR\`, \`en-DE\`, \`en-AE\`). Two lessons are written in German and in Arabic (right to left). More languages and scripts are in the technical fixtures (\`multilingual-slides\`, \`language-and-writing\`, \`localized-timeline\`, \`shape-overlays-rtl\`).
- \`design-and-media/\`: design, media and data-storytelling scenarios.

The generated decks follow the [design standard](../../skills/opf-author/references/design-standard.md) (DD-13). Each names one of the three themes (\`studio\`, \`night\`, \`gazette\`, a third of the decks each) and a layout for every slide, and sets no other design key: no color, font, size, alignment, background, header or footer. A deck has 8 to 12 slides: a cover, one divider and a closing on the theme's deep and accent grounds, one statement or one quote, and content slides of at most 30 words that never repeat a layout back to back (figures, a chart that says one thing, a table or comparison, cards with icons, a sequence). Their organizations, figures and quotations are fictional.

The decks carry no pictures yet. They ship in \`@openpresentation/opf\` and in the MCP server, and photographs would grow both; the picture layouts (\`cover-split\`, \`section-picture\`, \`agenda-beside\`, \`hero\`, \`image-beside\`, \`image\`) join the decks when the photo package is published. Until then the [showcase decks](../showcase/README.md) and the [slide-kind galleries](../kinds/README.md) show the themes with photographs. The format's other features (design overrides, custom catalogs, assets, video, code, furniture) are shown by the fixtures in \`examples/technical/\`.

Four decks here are hand-authored rather than generated. Three are teaching decks on the \`explainer\` and \`lesson\` narratives: \`presentation-types/machine-learning-explainer.opf.json\` introduces a subject to beginners, \`international/german-renewable-energy-lesson.opf.json\` is a school lesson in German and \`international/arabic-water-cycle-lesson.opf.json\` one in Arabic. The figures in the two lessons are real and name their source. The fourth is \`design-and-media/data-story-academy-corporate-programs.opf.json\`, a 16-slide corporate programs deck for Data Story Academy (datastoryacademy.com). Its cover panels, squiggles, cards and lockup are the deck's own vector artwork, embedded as SVG assets, and it shows sections, speaker notes, highlighted charts and blocks in cells on image backgrounds. The generator leaves all four alone, and \`pnpm check:examples-convert\` covers them like the generated decks.

Every generated deck validates with no warning (\`opf validate --fail-on warning\`; the generator refuses to write one that does not) and converts to PNG and PPTX with \`opf convert\` as it is; \`pnpm check:examples-convert\` keeps it so.
`;

async function loadCatalogs() {
  // The icon sets load one icon at a time; embed (synchronous) embeds an icon once it is loaded, so load every icon the pillars name.
  const icons = PILLARS.flatMap(({ list: items }) => items.map(([icon]) => ({ list: [{ text: icon, icon: `lucide:${icon}` }] })));
  await ensureIcons({ slides: [{ blocks: icons }] }, { catalogs: [gallery, ICON_SETS] });
  return Object.fromEntries(
    await Promise.all(Object.entries({ ...catalogKinds, themes: "themes" }).map(async ([name, kind]) => [name, await loadCatalogIds(kind)])),
  );
}

/**
 * One finished gallery deck: deckFor's document with every record it references embedded under catalogs.default by core
 * `embed`, with the gallery catalog registered. A deck that draws a warning or an error is refused: the examples are what
 * people and models copy.
 */
function embeddedDeckFor(spec, index, catalogs) {
  const { deck, folder, filename } = deckFor(spec, index, catalogs);
  const { document: recorded, unresolved } = embed(deck, { catalogs: [gallery, ICON_SETS] });
  const { document } = embedIcons(recorded, { catalogs: [gallery, ICON_SETS] });
  if (unresolved.length) throw new Error(`${folder}/${filename}: ${unresolved.map((entry) => entry.message).join("; ")}`);
  const findings = validate(document, { catalogs: [] }).findings.filter((finding) => finding.severity !== "info");
  if (findings.length) throw new Error(`${folder}/${filename}: ${findings.map((finding) => `${finding.ruleId} ${finding.path ?? ""} ${finding.message}`).join("; ")}`);
  return { deck: document, folder, filename };
}

/** Every file the generator owns, as [absolute path, exact contents]. */
async function generatedFiles() {
  const catalogs = await loadCatalogs();
  const files = [[path.join(examplesRoot, "README.md"), readme]];
  for (const [index, spec] of scenarioSpecs.entries()) {
    const { deck, folder, filename } = embeddedDeckFor(spec, index, catalogs);
    files.push([path.join(examplesRoot, folder, filename), `${JSON.stringify(deck, null, 2)}\n`]);
  }
  return files;
}

async function readOrNull(file) {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

// node scripts/generate-example-suite.mjs           regenerate examples/gallery (README and the 100 decks)
// node scripts/generate-example-suite.mjs --check   read-only: exit 1 when a committed file differs from the generator
async function main(argv) {
  const check = argv.includes("--check");
  const files = await generatedFiles();
  const drift = [];
  for (const [file, contents] of files) {
    if ((await readOrNull(file)) === contents) continue;
    drift.push(path.relative(repoRoot, file));
    if (!check) {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, contents, "utf8");
    }
  }
  if (check) {
    if (drift.length) {
      console.error(`generate-example-suite: ${drift.length} of ${files.length} generated files differ from the generator (run node scripts/generate-example-suite.mjs and review the diff):`);
      for (const file of drift) console.error(`  ${file}`);
      process.exitCode = 1;
    } else console.log(`generate-example-suite: ${files.length} generated files match the generator`);
    return;
  }
  console.log(`wrote ${drift.length} of ${files.length} generated files (${scenarioSpecs.length} OPF gallery examples and the README)`);
}

export { scenarioSpecs, deckFor, embeddedDeckFor, generatedFiles, loadCatalogIds, loadCatalogs, catalogKinds, playbook };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
