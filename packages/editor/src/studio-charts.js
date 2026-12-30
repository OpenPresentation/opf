// Plain data so hosts can list examples without importing the canvas or renderer.
export const shipments = {
  columns: ["Quarter", "North", "South"],
  rows: [["Q1", 24, 19], ["Q2", 28, 22], ["Q3", 35, 27], ["Q4", 41, 34]],
};

const samples = [];
function examples(types, title, data, alt, options = {}) {
  for (const type of types) samples.push([type, title, { type, data, alt, ...options }]);
}

examples(["column", "line", "bar", "line-with-markers", "area", "stacked-area", "stacked-bar", "stacked-column",
  "stacked-line", "stacked-line-with-markers"], "Shipments by region", shipments,
  "Shipments rose in both regions, from 24 to 41 in the north and 19 to 34 in the south.");
examples(["100pct-stacked-area", "100pct-stacked-bar", "100pct-stacked-column", "100pct-stacked-line", "100pct-stacked-line-with-markers"], "Share of shipments by region", shipments,
  "The north accounted for just over half of shipments each quarter.");
examples(["radar", "filled-radar", "radar-with-markers"], "How customers rated each store", {
  columns: ["Rating out of five", "Market Street", "Park Lane"],
  rows: [["Selection", 4.5, 3.4], ["Value", 3.8, 4.6], ["Speed", 4.2, 3.5], ["Service", 4.6, 4.1], ["Location", 3.3, 4.3]],
}, "Market Street led on selection, speed and service. Park Lane scored higher on value and location.");
examples(["pie", "doughnut", "treemap"], "Where customers collected orders", {
  columns: ["Location", "Orders"], rows: [["Store", 640], ["Locker", 220], ["Counter", 140]],
}, "Customers picked up 640 of 1,000 orders in the store.");
examples(["combo"], "More orders arrived on time each month", {
  columns: ["Month", "Orders", { name: "On time", format: "0%" }],
  rows: [["Jan", 420, 0.83], ["Feb", 455, 0.87], ["Mar", 510, 0.92], ["Apr", 540, 0.96]],
}, "Orders rose from 420 to 540 and on-time delivery improved from 83% to 96%.",
{ axes: { value: { title: "Orders" }, secondary: { title: "On time" } }, series: [{ name: "On time", draw: "line", axis: "secondary" }] });
const waits = {
  columns: ["Store", "Orders", "Wait", "Staff"],
  rows: [["North", 90, 4, 5], ["South", 58, 6, 2], ["West", 120, 7, 4], ["Central", 145, 3, 9], ["East", 80, 5, 3]],
};
const axes = { category: { title: "Orders per hour" }, value: { title: "Wait in minutes" } };
examples(["scatter"], "Which stores have the longest waits?", {
  columns: waits.columns.slice(0, 3), rows: waits.rows.map(row => row.slice(0, 3)),
}, "West has a seven-minute wait. Central handles more orders with a three-minute wait.",
{ mapping: { x: "Orders", series: ["Wait"] }, axes });
examples(["bubble"], "Central handles the most orders with the largest team", waits,
  "Bubble size shows staff count. Central has nine staff and a three-minute wait. West has four staff and a seven-minute wait.",
  { mapping: { x: "Orders", series: ["Wait"], size: "Staff" }, axes });
examples(["scatter-straight-lines", "scatter-straight-lines-with-markers"], "Sales and profit moved together until April", {
  columns: ["Month", { name: "Sales", format: "$#,##0" }, { name: "Profit", format: "$#,##0" }],
  rows: [["Jan", 4500, 620], ["Feb", 5100, 720], ["Mar", 5800, 860], ["Apr", 6400, 740]],
}, "April sales rose to $6,400 while profit fell to $740.", { axes: { category: { title: "Sales" }, value: { title: "Profit" } } });
examples(["stock"], "Closing prices gained $4 over four trading days", {
  columns: ["Day", "Open", "High", "Low", "Close"],
  rows: [["Mon", 41, 44, 40, 43], ["Tue", 43, 45, 41, 42], ["Wed", 42, 46, 41, 45], ["Thu", 45, 48, 44, 47]],
}, "The price closed at $43 on Monday and $47 on Thursday.", { axes: { value: { title: "Price in dollars" } } });
examples(["sunburst"], "Orders by region and city", {
  columns: ["Region", "City", "Orders"],
  rows: [["West", "Portland", 260], ["West", "Seattle", 180], ["East", "Boston", 120], ["East", "New York", 220]],
}, "The west handled 440 orders and the east handled 340.", { mapping: { levels: ["City"] } });
examples(["bullet"], "How close are stores to the service goal?", {
  columns: ["Store", { name: "On time", format: "0%" }, { name: "Goal", format: "0%" }],
  rows: [["East", 0.92, 0.9], ["West", 0.81, 0.9], ["North", 0.87, 0.9]],
}, "Only East exceeded the 90% target.", { mapping: { target: "Goal" }, bands: [{ to: 0.8 }, { to: 0.9 }, { to: 1 }] });
examples(["pictogram"], "Most teams now review work every week", {
  columns: ["Team", "People in ten"], rows: [["Design", 9], ["Engineering", 7], ["Sales", 5], ["Support", 3]],
}, "Nine in ten designers review work weekly, and three in ten people in support.", { pictogram: { icon: "lucide:user", total: 10 } });
examples(["radial-bar"], "Support leads on training", {
  columns: ["Team", { name: "Trained", format: "0%" }], rows: [["Support", 0.92], ["Sales", 0.76], ["Product", 0.58], ["Finance", 0.41]],
}, "92% of support is trained, and 41% of finance.", { highlight: { categories: ["Support"] } });
examples(["box-and-whisker"], "How long did deliveries take?", {
  columns: ["Route", "Minutes"],
  rows: [["North", 12], ["North", 18], ["North", 21], ["North", 23], ["North", 26],
    ["South", 19], ["South", 22], ["South", 27], ["South", 32], ["South", 45]],
}, "Median delivery took 21 minutes in the north and 27 in the south.");
examples(["histogram"], "Most orders arrived in 10 to 20 minutes", {
  columns: ["Minutes", "Orders"], rows: [["0–10", 12], ["10–20", 62], ["20–30", 21], ["30–40", 5]],
}, "62 out of 100 orders arrived in 10 to 20 minutes.");
examples(["pareto"], "Late delivery caused half of complaints", {
  columns: ["Reason", "Complaints"], rows: [["Late", 50], ["Damaged", 26], ["Missing", 16], ["Other", 8]],
}, "Late deliveries and damage accounted for 76 out of 100 complaints.");
examples(["funnel"], "From product view to purchase", {
  columns: ["Step", "Visitors"], rows: [["Viewed", 1250], ["Added to cart", 680], ["Checkout", 415], ["Paid", 360]],
}, "Of 1,250 visitors who viewed the product, 360 paid for it.", { colors: ["#132B46", "#245885", "#458BA8", "#92CED0"] });
examples(["waterfall"], "How the order backlog changed", {
  columns: ["Step", "Orders"], rows: [["Opening", 120], ["Received", 75], ["Shipped", -92], ["Cancelled", -8]],
}, "The backlog fell from 120 to 95 orders.");
examples(["world"], "Orders by country", {
  columns: ["Country", "Orders"], rows: [["Canada", 155], ["Brazil", 260], ["Germany", 195], ["Japan", 340], ["Australia", 120]],
}, "Japan had the most orders at 340, followed by Brazil at 260.");

export const chartStarters = samples;
