export const sections = [
  { id: "overview", href: "/", label: "Overview", title: "Executive overview", description: "Review recurring revenue, serving cost, and engagement to decide where to investigate." },
  { id: "revenue", href: "/revenue", label: "Revenue", title: "Revenue & contribution", description: "Track recurring revenue movement and compare contribution across subscription plans." },
  { id: "usage", href: "/usage", label: "Usage & costs", title: "AI usage & costs", description: "Follow active-user trends and see which models account for serving costs." },
  { id: "allowances", href: "/allowances", label: "Allowances", title: "Usage allowances", description: "See how many active users reach an allowance and how often they see an upgrade prompt." },
  { id: "conversion", href: "/conversion", label: "Conversion", title: "Free-to-paid conversion", description: "Compare 30-day conversion by first-week allowance exposure in a synthetic signup scenario." },
  { id: "actions", href: "/actions", label: "Actions", title: "Action review", description: "Review AI suggestions and check where approved actions arrived." },
];

export function dashboardHref(href, { month, plan, segment }) {
  const search = new URLSearchParams();
  if (month) search.set("month", month);
  if (plan) search.set("plan", plan);
  if (segment) search.set("segment", segment);
  return search.size ? href + "?" + search.toString() : href;
}

export function recordsHref(filters, options = {}) {
  const href = dashboardHref("/records", filters);
  const search = new URLSearchParams(href.split("?")[1]);
  for (const [key, value] of Object.entries(options)) {
    if (value) search.set(key, value);
  }
  return search.size ? "/records?" + search.toString() : "/records";
}
