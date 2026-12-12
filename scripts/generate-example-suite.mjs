import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gallery } from "@openpresentation/gallery";
import { colorContrast } from "../packages/javascript/dist/composition.js";
import { embed, validate } from "../packages/javascript/dist/index.js";
import { galleryArtwork } from './gallery-artwork.mjs';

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

const catalogKinds = {
  audiences: "audiences",
  chartTypes: "chart-types",
  colorSchemes: "color-schemes",
  fontSchemes: "font-schemes",
  languages: "languages",
  layouts: "layouts",
  narratives: "narratives",
  purposes: "purposes",
  socialPlatforms: "social-platforms",
  themes: "themes",
  tones: "tones",
};

function slug(value) {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Deprecated catalog records (e.g. chart types outside the supported
// set) stay resolvable but are never picked for new examples.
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

/** Font schemes the gallery gained after the suite was designed (v0.35 script defaults): see loadCatalogs. */
/** Chart types the gallery gained after the suite was designed (FR-07's bullet, which needs a target column): see loadCatalogs. */
const CHART_TYPES_ADDED_SINCE = new Set(["bullet"]);
const FONT_SCHEMES_ADDED_SINCE = new Set(["times-new-roman-arial", "leelawadee-ui", "ebrima", "segoe-ui-regular",
  // DD-02 pairings
  "playfair-source", "lora-figtree", "garamond-figtree", "bitter-roboto", "caslon-work", "montserrat-source", "bebas-source", "anton-work", "redhat", "raleway-source", "poppins-opensans", "figtree", "source-sans"]);
/** Color schemes the gallery gained after the suite was designed (DD-01's theme schemes): see loadCatalogs. */
const COLOR_SCHEMES_ADDED_SINCE = new Set(["gazette", "night", "studio"]);
/** Retired color schemes and the scheme that takes their place in the choice (DD-01): see loadCatalogs. */
const COLOR_SCHEMES_RETIRED = new Map([["black-and-white", "slate-gray"]]);

function pick(values, index, offset = 0) {
  return values[(index + offset) % values.length];
}

function titleCase(value) {
  return value
    .split(/[-\s]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

function orgId(name) {
  return slug(name).slice(0, 36);
}

function orgDomain(name) {
  return `${slug(name)}.example`;
}

function legalNameFor(spec) {
  if (spec.folder === "government" || spec.folder === "education") return spec.org;
  if (spec.area.toLowerCase().includes("nonprofit")) return spec.org;
  if (spec.area.toLowerCase().includes("public")) return spec.org;
  if (spec.org.includes("Foundation") || spec.org.includes("Commission") || spec.org.includes("Department")) return spec.org;
  return `${spec.org}, Inc.`;
}

function metricValue(index) {
  const values = ["18%", "$4.8M", "11 days", "2.4x", "91%", "42 pts", "$820K", "31%"];
  return values[index % values.length];
}

function evidenceMetric(index) {
  // Fictional gallery data: keep each value, unit and change dimensionally consistent.
  // Currency stays formatted in value because OPF's unit follows the value.
  const samples = [
    { value: 18, unit: "%", delta: "+6 pts", trend: "up" },
    { value: "$4.8M", delta: "+$0.3M", trend: "up" },
    { value: 11, unit: "days", delta: "-3 days", trend: "down" },
    { value: 2.4, unit: "x", delta: "+0.3x", trend: "up" },
    { value: 91, unit: "%", delta: "+6 pts", trend: "up" },
    { value: 42, unit: "pts", delta: "+6 pts", trend: "up" },
    { value: "$820K", delta: "+$20K", trend: "up" },
    { value: 31, unit: "%", delta: "+6 pts", trend: "up" },
  ];
  return { ...samples[index % samples.length], label: "Illustrative result" };
}

function trend(index) {
  return ["up", "flat", "down"][index % 3];
}

function color(index, offset = 0) {
  const palette = [
    "#0F172A",
    "#1D4ED8",
    "#047857",
    "#B45309",
    "#BE123C",
    "#6D28D9",
    "#0369A1",
    "#334155",
    "#F8FAFC",
    "#E2E8F0",
    "#F59E0B",
    "#14B8A6",
  ];
  return pick(palette, index, offset);
}

function blendColor(from, to, amount) {
  return '#' + [1, 3, 5].map(offset => Math.round(
    Number.parseInt(from.slice(offset, offset + 2), 16) * (1 - amount) +
    Number.parseInt(to.slice(offset, offset + 2), 16) * amount,
  ).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function darkGalleryBackground(index) {
  return densityFor(index) === 'sparse' ? index % 3 === 2 : index % 8 === 1;
}

function galleryTextColor(index, offset) {
  const dark = darkGalleryBackground(index), preferred = color(index, offset);
  // Include panel fills and the darkest possible 20%-opacity image on white.
  const backgrounds = dark ? ['#0F172A', '#334155'] : ['#CCCCCC', '#F8FAFC'];
  for (let step = 0; step <= 100; step++) {
    const candidate = blendColor(preferred, dark ? '#FFFFFF' : '#000000', step / 100);
    if (backgrounds.every(background => colorContrast(candidate, background) >= 4.5)) return candidate;
  }
  throw new Error('No readable fictional-gallery color was found.');
}

function backgroundFor(index) {
  const variants = [
    "light1",
    "dark1",
    "#F8FAFC",
    { type: "theme", slot: "light2" },
    { type: "solid", color: "#FFFFFF", opacity: 1 },
    {
      type: "gradient",
      gradient: {
        angle: 35,
        stops: [
          { color: blendColor(color(index, 1), '#FFFFFF', .9), position: 0 },
          { color: blendColor(color(index, 4), '#FFFFFF', .9), position: 1 },
        ],
      },
      opacity: 0.94,
    },
    {
      type: "image",
      src: "asset:cover-bg",
      fit: "cover",
      opacity: 0.2,
    },
    {
      type: "pattern",
      pattern: {
        preset: "wdUpDiag",
        foregroundColor: "#CBD5E1",
        backgroundColor: "#FFFFFF",
      },
      opacity: 0.18,
    },
  ];
  return pick(variants, index);
}

function assetsFor(spec, index) {
  const id = orgId(spec.org);
  const assets = {
    "brand-logo": {
      src: `./assets/${id}-logo.svg`,
      alt: `${spec.org} logo`,
      mediaType: "image/svg+xml",
    },
    "brand-logo-light": {
      src: `./assets/${id}-logo-light.svg`,
      alt: `${spec.org} light logo`,
      mediaType: "image/svg+xml",
    },
    "brand-icon": {
      src: `./assets/${id}-icon.svg`,
      alt: `${spec.org} icon`,
      mediaType: "image/svg+xml",
    },
    "cover-bg": {
      src: `./assets/${id}-cover-${(index % 5) + 1}.jpg`,
      alt: `${spec.area} background image`,
      mediaType: "image/jpeg",
    },
    "supporting-photo": {
      src: `./assets/${id}-field-photo.jpg`,
      alt: `${spec.area} field context`,
      mediaType: "image/jpeg",
    },
    "demo-video": {
      src: `./media/${id}-demo.mp4`,
      title: `${spec.area} walkthrough`,
      mediaType: "video/mp4",
    },
    "metric-data": {
      src: `./data/${slug(spec.title)}.csv`,
      mediaType: "text/csv",
      title: `${spec.title} data`,
    },
    watermark: {
      src: `./assets/${id}-watermark.png`,
      alt: `${spec.org} watermark`,
      mediaType: "image/png",
    },
  };
  for(const [name,png]of Object.entries(galleryArtwork(spec.org,index,{dark:darkGalleryBackground(index)}))){
    assets[name]={...assets[name],src:`data:image/png;base64,${png.toString('base64')}`,mediaType:'image/png',description:'Original abstract demonstration artwork for this fictional organization. MIT licensed with OpenPresentation/opf; generated by scripts/gallery-artwork.mjs (v3). No fonts or external images are used.'};
  }
  return assets;
}

// RR-71: logos live on the organization. Every fourth deck gives the full logo for both backgrounds plus an icon and
// a wordmark; the others one logo for every shape.
function organizationLogo(index) {
  return index % 4 === 0
    ? {
        full: { onLight: "asset:brand-logo", onDark: "asset:brand-logo-light" },
        icon: "asset:brand-icon",
        wordmark: "asset:brand-logo",
      }
    : "asset:brand-logo";
}

// RR-96 (gallery 4): the catalog has no `dark` theme; dark is a `design.variant` of every theme. The 100 decks keep a
// rotation of four slots; the third slot (the former `dark` decks) adds `variant: "dark1"` when the deck's own background
// is dark1. The other backgrounds of those decks (light, picture, pattern) are drawn light, because design.background
// overrides the theme's, so they get no variant. DD-07: the wave 1 themes replace the retired ones by look (bold -> studio,
// classic -> gazette, minimal -> night).
const EXAMPLE_THEMES = ["studio", "gazette", "gazette", "night"];

function themeFor(catalogs, index, background) {
  for (const id of EXAMPLE_THEMES) {
    if (!catalogs.themes.includes(id)) throw new Error(`The gallery catalog has no "${id}" theme, which the example decks use.`);
  }
  const slot = index % EXAMPLE_THEMES.length;
  const formerDark = slot === 2;
  return { theme: EXAMPLE_THEMES[slot], ...(formerDark && background === "dark1" ? { variant: "dark1" } : {}) };
}

// The catalog rotation, except that a scheme the Latin faces cannot draw is replaced by a Latin one (RR-97).
function drawableFontScheme(catalogs, index) {
  const id = pick(catalogs.fontSchemes, index);
  return catalogs.latinFontSchemes.includes(id) ? id : pick(catalogs.latinFontSchemes, index);
}

function designFor(spec, index, catalogs, density) {
  const compact = density === "sparse";
  const background = compact ? pick(["light1", "#FFFFFF", "dark1"], index) : backgroundFor(index);
  const base = {
    ...themeFor(catalogs, index, background),
    colorScheme: compact
      ? pick(catalogs.colorSchemes, index)
      : {
          id: pick(catalogs.colorSchemes, index),
          primary: galleryTextColor(index, 1),
          secondary: galleryTextColor(index, 2),
          accent: galleryTextColor(index, 3),
          background: darkGalleryBackground(index) ? '#0F172A' : '#FFFFFF',
          text: darkGalleryBackground(index) ? '#F8FAFC' : '#0F172A',
          dark1: '#0F172A',
          dark2: '#334155',
          light1: '#FFFFFF',
          light2: '#F8FAFC',
        },
    fontScheme: compact
      ? drawableFontScheme(catalogs, index)
      : {
          id: drawableFontScheme(catalogs, index),
          heading: "Aptos Display",
          body: "Aptos",
          code: "Consolas",
        },
    dimensions: index % 9 === 0
      ? { preset: "16:10", widthInches: 13.333, heightInches: 8.333 }
      : pick(["widescreen", "16:9", "4:3", "16:10", "letter", "a4"], index),
    background,
    titleAlignment: pick(["start", "center", "end"], index),
    // LH-88: no deck-level contentAlignment. A deck value overrides every layout record, so a cycled "center" (a third of the decks) centred list and paragraph bodies (opf/centered-body); unset, the layout records decide: start-aligned bodies, centred cover, section, closing, statement and metrics.
    surface: index % 3 === 0 ? 'card' : 'none',
    imageFit: pick(["cover", "contain"], index),
    // Picture bullets draw the organization's logo; a sparse deck has no organization, so it keeps the character.
    listBullet: compact ? "character" : pick(["character", "image"], index),
  };

  // DD-06 (P0.5): no page furniture. The decks carried a watermark, a header (section label and brand icon) and a footer
  // (organization, a status line, the slide number) on most slides; designed decks rarely repeat any of them, so the examples
  // set none and a theme's one small mark (the short accent rule of its display titles) is all that recurs. The furniture
  // example is examples/technical/header-footer-logo-set.opf.json, which sets all three itself. An asset
  // no slide names any more (the watermark, most brand icons) leaves the deck's asset list with it.
  return base;
}

function chartRows(index) {
  const base = 12 + (index % 17);
  return [
    ["Q1", base, base - 3],
    ["Q2", base + 4, base - 1],
    ["Q3", base + 7, base + 1],
    ["Q4", base + 11, base + 3],
  ];
}

// The chart types that plot one series: a second series would not be drawn (opf/chart-series-dropped), or a Pareto
// chart of two would be drawn as clustered columns (opf/chart-mapping-adapted).
const ONE_SERIES_CHARTS = new Set(["funnel", "histogram", "pareto", "treemap", "waterfall"]);

function chartPayload(spec, index, catalogs, density) {
  const chartType = pick(catalogs.chartTypes, index);
  const one = ONE_SERIES_CHARTS.has(chartType);
  return {
    type: chartType,
    data: {
      columns: one ? ["Quarter", "Current"] : ["Quarter", "Current", "Baseline"],
      rows: one ? chartRows(index).map((row) => row.slice(0, 2)) : chartRows(index),
    },
  };
}

function tablePayload(spec, index) {
  return {
    columns: ["Workstream", "Owner", "Status", "Decision"],
    rows: [
      [spec.area, "Program lead", pick(["On track", "Watch", "At risk"], index), "Continue"],
      ["Data and reporting", "Analytics", pick(["On track", "Watch", "At risk"], index, 1), "Tighten metric definitions"],
      ["Field adoption", "Operations", pick(["On track", "Watch", "At risk"], index, 2), "Add weekly office hours"],
    ],
  };
}

function timelinePayload(spec, index) {
  const months = ["May", "Jun", "Jul", "Aug", "Sep", "Oct"];
  return {
    name: `${spec.area} execution path`,
    description: `Major milestones for ${spec.org}.`,
    events: [
      { when: pick(months, index), what: "Baseline", description: "Confirm current state, owners, and constraints." },
      { when: pick(months, index, 1), what: "Pilot", description: "Run a narrow pilot with visible success criteria." },
      { when: pick(months, index, 2), what: "Scale", description: "Expand the approach after risk review." },
      { when: pick(months, index, 3), what: "Embed", description: "Move reporting and routines into steady-state operations." },
    ],
  };
}

// The deck's language is the language of its text. Every generated deck is written in English, so the international
// scenarios name English as used in their region (en-JP, en-BR, en-DE, en-AE): they were tagged ja, pt, de and ar (the
// Arabic one right-to-left) over English text. The technical fixtures carry the decks in other languages and scripts
// (multilingual-slides, language-and-writing, localized-timeline, shape-overlays-rtl).
function languageFor(spec, index, catalogs, density) {
  const specific = [
    ["Japan", "en-JP"],
    ["India", "en-IN"],
    ["Brazil", "en-BR"],
    ["German", "en-DE"],
    ["Arabic", "en-AE"],
  ].find(([needle]) => spec.title.includes(needle));

  if (specific) {
    const id = specific[1];
    if (id === "en-AE") {
      return {
        bcp47: id,
        name: "English (United Arab Emirates)",
        direction: "ltr",
        script: "Latn",
        tags: ["international", "region"],
      };
    }
    return id;
  }

  if (density === "dense" && index % 11 === 0) {
    return {
      bcp47: "en-US",
      name: "English (United States)",
      direction: "ltr",
      fontScheme: pick(catalogs.fontSchemes, index),
      tags: [spec.folder, slug(spec.area)],
    };
  }

  return pick(["en-US", "en-GB", "en-CA", "en-AU"], index);
}

function richText(spec, index) {
  return [
    `${spec.org} should focus the next cycle on `,
    { text: spec.outcome.toLowerCase(), bold: true, color: galleryTextColor(index, 1) },
    ` while making the operating tradeoffs clear to ${spec.area.toLowerCase()} stakeholders.`,
  ];
}

function coverLayout(index) {
  return "cover";
}

function textLayout(index) {
  return "text";
}

function chartLayout(index) {
  return "chart";
}

function listLayout(index) {
  return "list";
}

/** An image layout, or undefined for a full-bleed photo, which is the slide's background rather than a layout (FA-22). */
function imageLayout(index) {
  return pick(["image", "image", "image", undefined], index);
}

function cellsSlide(spec, index, catalogs) {
  return {
    id: `s${index + 1}-regions`,
    section: "Operating model",
    title: "Operating Model",
    // OPF 0.35: each block names its cell of the slide's 3 x 3 grid with `region` (a slide without a layout).
    blocks: [
      {
        region: "top:start",
        metric: {
          value: metricValue(index),
          label: "Primary signal",
          description: spec.outcome,
          trend: trend(index),
        },
      },
      {
        region: "top:center+end",
        text: richText(spec, index),
      },
      {
        region: "middle+bottom:start",
        quote: {
          text: `The path is workable if we keep the metric simple and the decision owner visible.`,
          attribution: `${spec.area} working group`,
          source: "Stakeholder interview",
        },
      },
      {
        region: "middle+bottom:center+end",
        table: tablePayload(spec, index),
      },
    ],
    notes: "Use this slide to slow the conversation down around ownership and operating rhythm.",
  };
}

function blocksSlide(spec, index, catalogs) {
  return {
    id: `s${index + 1}-blocks`,
    section: "Evidence",
    // Half the decks keep the KPI overview (dashboard), half a full-height chart beside its notes (chart-beside), so a column of
    // dashboard cells never splits the chart and quote into shallow strips.
    layout: pick(["dashboard", "chart-beside"], index),
    title: "Evidence Pack",
    blocks: [
      {
        chart: chartPayload(spec, index + 9, catalogs, "medium"),
      },
      {
        quote: {
          text: `Teams already know where the friction is; the deck makes the sequence of choices explicit.`,
          attribution: "Program sponsor",
          source: "Planning interview",
        },
      },
      {
        metric: evidenceMetric(index + 2),
      },
    ],
  };
}

function codeSlide(spec, index, catalogs) {
  return {
    id: `s${index + 1}-code`,
    section: "Appendix",
    layout: "code",
    title: "Decision Rule",
    code: {
      source: [
        "const score = urgency * confidence;",
        "if (score >= threshold) {",
        "  routeToSponsor(workstream);",
        "} else {",
        "  keepInWeeklyReview(workstream);",
        "}",
      ].join("\n"),
      language: "ts",
      filename: `${slug(spec.title)}-rule.ts`,
    },
    hidden: index % 3 === 0,
  };
}

function mediaSlide(spec, index, catalogs) {
  if (index % 2 === 0) {
    const layout = imageLayout(Math.floor(index / 2));
    const alt = `${spec.area} context photo for ${spec.org}`;
    // A full-bleed photo is the slide's image background: it fills the slide behind the title and moves nothing.
    if (layout === undefined) return {
      id: `s${index + 1}-image`,
      section: "Context",
      title: "Field Context",
      design: { background: { type: "image", src: "asset:supporting-photo", alt } },
      notes: "Use the image as context, not decoration.",
    };
    return {
      id: `s${index + 1}-image`,
      section: "Context",
      layout,
      title: "Field Context",
      type: "image",
      image: {
        src: "asset:supporting-photo",
        alt,
        title: `${spec.area} context`,
      },
      notes: "Use the image as context, not decoration.",
    };
  }

  return {
    id: `s${index + 1}-video`,
    section: "Context",
    layout: "image-beside",
    title: "Demo Moment",
    type: "video",
    video: {
      src: "asset:demo-video",
      title: `${spec.area} walkthrough`,
      description: `Short clip demonstrating the proposed ${spec.area.toLowerCase()} workflow.`,
    },
  };
}

function slidesFor(spec, index, catalogs, density) {
  const slides = [
    {
      id: "s1",
      section: "Opening",
      layout: coverLayout(index),
      tag: spec.area,
      title: spec.title,
      subtitle: `${spec.org} ${spec.deckType}`,
      notes: `Open by naming the decision: ${spec.outcome}.`,
    },
    {
      id: "s2",
      section: "Context",
      layout: textLayout(index),
      title: "Why This Matters",
      text: richText(spec, index),
    },
    {
      id: "s3",
      section: "Evidence",
      layout: chartLayout(index),
      title: "Signal Trend",
      type: "chart",
      chart: chartPayload(spec, index, catalogs, density),
    },
  ];

  if (density === "sparse") {
    slides.push({
      id: "s4",
      section: "Next",
      layout: listLayout(index),
      title: "Next Steps",
      items: [
        `Agree on the owner for ${spec.area.toLowerCase()}.`,
        "Confirm the reporting cadence.",
        "Return with the first progress readout.",
      ],
    });
    return slides;
  }

  slides.push(
    {
      id: "s4",
      section: "Options",
      layout: "table-beside",
      title: "Decision Options",
      table: tablePayload(spec, index),
    },
    {
      id: "s5",
      section: "Plan",
      layout: "timeline",
      title: "Execution Timeline",
      type: "timeline",
      timeline: timelinePayload(spec, index),
    },
  );

  if (density === "medium") {
    slides.push({
      id: "s6",
      section: "Close",
      layout: listLayout(index + 2),
      title: "The Ask",
      bullets: [
        { text: `Approve the next milestone for ${spec.outcome.toLowerCase()}.`, level: 0 },
        { text: "Assign an executive sponsor and one accountable owner.", level: 0 },
        { text: "Review progress in the next operating meeting.", level: 0 },
      ],
    });
    return slides;
  }

  slides.push(
    cellsSlide(spec, index, catalogs),
    blocksSlide(spec, index, catalogs),
    mediaSlide(spec, index, catalogs),
    codeSlide(spec, index, catalogs),
    {
      id: "s10",
      section: "Close",
      layout: listLayout(index + 3),
      title: "Decision and Follow Through",
      items: [
        ["Commit to ", { text: spec.outcome.toLowerCase(), bold: true }],
        { text: "Name the sponsor and operating owner.", description: "Keep one person accountable for momentum." },
        { text: "Publish the progress rhythm.", description: "Use the same metric definitions every week." },
        { text: "Return with proof.", description: "Bring customer, employee, resident, or learner evidence into the next review." },
      ],
    },
  );

  return slides;
}

// The deck's own records (OPF 0.15): catalogs.custom, keyed by id. Gallery records are referenced by bare id and
// resolve in the default catalog; the example embedding script outside the repository embeds them.
function catalogOverrides(spec, index, catalogs) {
  const customId = `${slug(spec.title)}-arc`;
  return {
    custom: {
      narratives: {
        [customId]: {
          name: `${titleCase(spec.area)} Decision Arc`,
          summary: `A custom arc for ${spec.org}.`,
          description: `${spec.title} uses a compact evidence-to-decision arc for ${spec.org}.`,
          beats: [
            { id: "context", name: "Context", type: "text", layout: "text" },
            { id: "evidence", name: "Evidence", type: "chart", layout: "chart" },
            { id: "decision", name: "Decision", type: "list", layout: "list" },
          ],
        },
      },
      themes: {
        [`${slug(spec.org)}-theme`]: {
          name: `${spec.org} Working Theme`,
          colorScheme: pick(catalogs.colorSchemes, index),
          fontScheme: pick(catalogs.fontSchemes, index),
          // Catalog themes use slots. The deck's authored light2 is #F8FAFC;
          // literal deck/slide backgrounds remain explicit design overrides.
          background: { type: "theme", slot: pick(["light1", "dark1", "light2"], index) },
          tags: [slug(spec.area), "example"],
        },
      },
      colorSchemes: {
        [`${slug(spec.org)}-signal`]: {
          name: `${spec.org} Signal Palette`,
          accent1: color(index, 1),
          accent2: color(index, 2),
          accent3: color(index, 3),
          accent4: color(index, 4),
          accent5: color(index, 5),
          accent6: color(index, 6),
          dark1: "#0F172A",
          dark2: "#334155",
          light1: "#FFFFFF",
          light2: "#F8FAFC",
          hyperlink: "#2563EB",
          followedHyperlink: "#7C3AED",
        },
      },
    },
  };
}

/** A target duration in minutes: the rotation, kept inside the range the deck's gallery narrative suits. */
function durationFor(index, range) {
  const minutes = 8 + (index % 25);
  if (!range) return minutes;
  return Math.min(range.max ?? minutes, Math.max(range.min ?? minutes, minutes));
}

function densityFor(index) {
  const position = index % 10;
  if (position < 2) return "sparse";
  if (position < 6) return "medium";
  return "dense";
}

/** Remove the generated artwork a deck never references (`asset:<name>`), so it carries only the pictures it draws. */
function dropUnusedArtwork(deck) {
  const { assets, ...rest } = deck;
  const used = new Set([...JSON.stringify(rest).matchAll(/"asset:([^"]+)"/g)].map((match) => match[1]));
  for (const [name, asset] of Object.entries(assets)) {
    if (asset.src?.startsWith("data:image/") && !used.has(name)) delete assets[name];
  }
}

function deckFor(rawSpec, index, catalogs) {
  const [folder, title, org, area, outcome] = rawSpec;
  const density = densityFor(index);
  const orgSlug = orgId(org);
  const socialOne = pick(catalogs.socialPlatforms, index);
  const socialTwo = pick(catalogs.socialPlatforms, index, 3);
  const audienceOne = pick(catalogs.audiences, index);
  const audienceTwo = pick(catalogs.audiences, index, 4);
  const purpose = pick(catalogs.purposes, index);
  const tone = pick(catalogs.tones, index);
  const language = pick(catalogs.languages, index);
  const narrative = pick(catalogs.narratives, index);
  const spec = {
    folder,
    title,
    org,
    area,
    outcome,
    deckType: area,
  };

  const deck = density === "sparse" ? {
    name: title,
    language: languageFor(spec, index, catalogs, density),
    audience: density === "sparse"
      ? [audienceOne]
      : [
          audienceOne,
          {
            id: audienceTwo,
            attentionBudgetMinutes: 18 + (index % 18),
            technicalFluency: pick(["low", "medium", "high", "mixed"], index),
            decisionPower: pick(["informational", "advisory", "decision-maker"], index),
            recommendedNarratives: [narrative],
            recommendedTones: [tone],
          },
        ],
    purpose: density === "sparse"
      ? purpose
      : {
          id: purpose,
          outcome,
          successCriteria: [
            "The audience can state the decision in one sentence.",
            "The owner and next checkpoint are explicit.",
          ],
        },
    tone: density === "sparse"
      ? tone
      : {
          id: tone,
          voiceCues: [
            "Make the decision visible.",
            "Use concrete operating language.",
          ],
          avoid: [
            "Do not bury the ask.",
            "Do not over-explain obvious context.",
          ],
        },
    // A dense deck points at its own record in catalogs.custom.narratives (see catalogOverrides).
    narrative: density === "dense" ? `${slug(title)}-arc` : narrative,
    design: designFor(spec, index, catalogs, density),
    slides: slidesFor(spec, index, catalogs, density),
  } : {
    $schema: schemaId,
    name: title,
    description: `${title} is a fictional OPF example for ${area.toLowerCase()} teams. It demonstrates a realistic presentation structure with catalog-backed design and content payloads.`,
    filename: slug(title),
    language: languageFor(spec, index, catalogs, density),
    audience: [
      audienceOne,
      {
        id: audienceTwo,
        attentionBudgetMinutes: 18 + (index % 18),
        technicalFluency: pick(["low", "medium", "high", "mixed"], index),
        decisionPower: pick(["informational", "advisory", "decision-maker"], index),
        recommendedNarratives: [narrative],
        recommendedTones: [tone],
      },
    ],
    purpose: {
      id: purpose,
      outcome,
      successCriteria: [
        "The audience can state the decision in one sentence.",
        "The owner and next checkpoint are explicit.",
      ],
    },
    tone: {
      id: tone,
      voiceCues: [
        "Make the decision visible.",
        "Use concrete operating language.",
      ],
      avoid: [
        "Do not bury the ask.",
        "Do not over-explain obvious context.",
      ],
    },
    // A dense deck points at its own record in catalogs.custom.narratives (see catalogOverrides).
    narrative: density === "dense" ? `${slug(title)}-arc` : narrative,
    design: designFor(spec, index, catalogs, density),
    slides: slidesFor(spec, index, catalogs, density),
  };

  if (density !== "sparse") {
    deck.organization = index % 7 === 0
      ? [
          {
            id: orgSlug,
            name: org,
            logo: organizationLogo(index),
            domain: orgDomain(org),
            email: `hello@${orgDomain(org)}`,
            tagline: outcome,
            role: "primary",
            socials: {
              [socialOne]: `@${orgSlug}`,
            },
          },
          {
            id: `${orgSlug}-partner`,
            name: `${titleCase(area)} Partner Office`,
            role: "partner",
            domain: `partner-${orgDomain(org)}`,
          },
        ]
      : {
          id: orgSlug,
          name: org,
          legalName: legalNameFor(spec),
          logo: organizationLogo(index),
          domain: orgDomain(org),
          email: `hello@${orgDomain(org)}`,
          phone: `+1555${String(1000000 + index).slice(0, 7)}`,
          tagline: outcome,
          role: "primary",
          socials: {
            [socialOne]: `@${orgSlug}`,
            [socialTwo]: `https://${socialTwo}.example/${orgSlug}`,
          },
        };
    deck.speaker = index % 6 === 0
      ? [
          {
            id: "maya",
            name: "Maya Chen",
            title: "Program Sponsor",
            photo: "asset:supporting-photo",
            email: `maya@${orgDomain(org)}`,
            organization: orgSlug,
            socials: { [socialOne]: "@maya-chen" },
          },
          {
            id: "jon",
            name: "Jon Alvarez",
            title: "Operating Lead",
            organization: orgSlug,
            socials: { [socialTwo]: "@jon-alvarez" },
          },
        ]
      : {
          id: "speaker",
          name: pick(["Maya Chen", "Jon Alvarez", "Priya Raman", "Samira Okafor", "Evan Brooks"], index),
          title: pick(["Program Sponsor", "Operating Lead", "Director of Strategy", "Chief of Staff", "Product Lead"], index),
          organization: orgSlug,
          bio: `Leads ${area.toLowerCase()} planning for ${org}.`,
          socials: { [socialOne]: `@${orgSlug}-speaker` },
        };
    deck.author = index % 4 === 0 ? ["OPF Example Generator", "Open Presentation"] : "OPF Example Generator";
    deck.takeaway = index % 3 === 0
      ? [outcome, "The next decision and owner should be visible on the final slide."]
      : outcome;
    deck.duration = durationFor(index, density === "dense" ? undefined : catalogs.narrativeDurations[narrative]);
    deck.tags = [folder, slug(area), slug(purpose), slug(tone), density];
    deck.assets = assetsFor(spec, index);
    deck.extensions = {
      example: {
        folder,
        density,
        scenario: slug(title),
        generatedBy: "scripts/generate-example-suite.mjs",
      },
    };
  }

  if (density === "dense") {
    deck.catalogs = catalogOverrides(spec, index, catalogs);
  }
  if (deck.assets) dropUnusedArtwork(deck);

  return { deck, folder, filename: `${slug(title)}.opf.json` };
}

const readme = `# OPF Example Gallery

This folder contains broader OPF examples organized by scenario instead of by isolated schema feature.

- \`industries/\`: vertical market and operating model examples.
- \`business-functions/\`: department and function-specific decks.
- \`education/\`: K-12, higher education, research, and workforce learning examples.
- \`government/\`: public-sector, civic, regulator, and public engagement examples.
- \`presentation-types/\`: common deck shapes such as pitches, QBRs, training, incident reviews, and reports.
- \`international/\`: region-specific examples, written in English and tagged with the English of their region (\`en-JP\`, \`en-IN\`, \`en-BR\`, \`en-DE\`, \`en-AE\`). The decks in other languages and scripts are the technical fixtures (\`multilingual-slides\`, \`language-and-writing\`, \`localized-timeline\`, \`shape-overlays-rtl\`).
- \`design-and-media/\`: examples that stress design, image, video, and data-storytelling choices.

The root-level examples one directory up remain compact regression fixtures. The gallery examples are intentionally more varied: some are sparse OPF documents, while others use catalog overrides, assets, metadata, blocks in the cells of the slide grid, blocks, and richer design configuration.

The decks set no header, footer, slide number or watermark (DD-06: page furniture is off by default; \`technical/header-footer-logo-set.opf.json\` one directory up is the furniture example). Brand marks, cover artwork and supporting photos are original MIT-licensed abstract illustrations embedded as PNG data URIs. They work offline without fonts or an image resolver and can be regenerated with \`scripts/gallery-artwork.mjs\`. They are fictional demonstration artwork, not photographs or third-party logos: a supporting photo is an abstract landscape that stands in for a real photograph, which is what a deck of your own would carry there.

One deck here is hand-authored rather than generated: \`design-and-media/data-story-academy-corporate-programs.opf.json\`, a 16-slide corporate programs deck for Data Story Academy (datastoryacademy.com). Its cover panels, squiggles, cards and lockup are the deck's own vector artwork, embedded as SVG assets, and it shows sections, speaker notes, highlighted charts and blocks in cells on image backgrounds. The generator leaves it alone, and \`pnpm check:examples-convert\` covers it like the generated decks.

Every gallery deck converts to PNG and PPTX with \`opf convert\` as it is, and \`pnpm check:examples-convert\` keeps it so. Two kinds of reference remain authoring examples, because their files are not embedded and no conversion reads them: each deck's \`demo-video\` asset (\`./media/<organization>-demo.mp4\`) and its \`metric-data\` asset (\`./data/<title>.csv\`). The video slide draws its placeholder and the data asset feeds nothing on the page, so neither makes a conversion fail; playback and data resolution belong to the application that opens the deck.
`;

async function loadCatalogs() {
  const catalogs = Object.fromEntries(
    await Promise.all(Object.entries(catalogKinds).map(async ([name, kind]) => [name, await loadCatalogIds(kind)])),
  );
  // A deck takes its font scheme by position in this list (pick(catalogs.fontSchemes, index)), so a scheme added to the catalog
  // would move the choice of every deck after it, and their golden pictures with it. Schemes added since the suite was designed
  // stay out of the choice; they are script defaults, which draw no English deck anyway.
  catalogs.fontSchemes = catalogs.fontSchemes.filter((id) => !FONT_SCHEMES_ADDED_SINCE.has(id));
  catalogs.chartTypes = catalogs.chartTypes.filter((id) => !CHART_TYPES_ADDED_SINCE.has(id));
  // The same holds for color schemes: new ones stay out of the choice, and a retired one keeps its place in the list under the
  // id that replaced it, so no other deck moves to another scheme.
  catalogs.colorSchemes = [...catalogs.colorSchemes.filter((id) => !COLOR_SCHEMES_ADDED_SINCE.has(id)), ...COLOR_SCHEMES_RETIRED.keys()]
    .sort((a, b) => a.localeCompare(b))
    .map((id) => COLOR_SCHEMES_RETIRED.get(id) ?? id);
  // RR-97: the decks are English, so the font scheme they draw with must be one the bundled Latin faces cover. A complex
  // script or East Asian scheme names proprietary faces (Aparajita, Meiryo) whose open replacements are optional
  // @expo-google-fonts packages, so `opf convert` of such a deck fails with render/font-unavailable on a plain install.
  const latin = [];
  for (const id of catalogs.fontSchemes) {
    const record = JSON.parse(await readFile(path.join(catalogRoot, catalogKinds.fontSchemes, `${id}.json`), "utf8"));
    if (record.scriptGroup === "latin") latin.push(id);
  }
  const narrativeDurations = {};
  for (const id of catalogs.narratives) {
    const record = JSON.parse(await readFile(path.join(catalogRoot, catalogKinds.narratives, `${id}.json`), "utf8"));
    if (record.duration) narrativeDurations[id] = record.duration;
  }
  return { ...catalogs, latinFontSchemes: latin, narrativeDurations };
}

/**
 * One finished gallery deck: deckFor's document with every record it references embedded under
 * catalogs.default by core `embed`, with the gallery 2.x catalog registered.
 */
function embeddedDeckFor(spec, index, catalogs) {
  const { deck, folder, filename } = deckFor(spec, index, catalogs);
  const { document, unresolved } = embed(deck, { catalogs: [gallery] });
  if (unresolved.length) throw new Error(`${folder}/${filename}: ${unresolved.map((entry) => entry.message).join("; ")}`);
  // A lone text can draw on the theme's accent band, where the run's color may not read (opf/text-contrast): the run
  // then keeps its bold and takes the band's text color.
  for (const finding of validate(document, { only: ["opf/text-contrast"], catalogs: [] }).findings) {
    const match = /^\/slides\/(\d+)\/text\/(\d+)\/color$/.exec(finding.path ?? "");
    if (match) delete document.slides[Number(match[1])].text[Number(match[2])].color;
  }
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

export { scenarioSpecs, deckFor, embeddedDeckFor, generatedFiles, loadCatalogIds, loadCatalogs, catalogKinds };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
