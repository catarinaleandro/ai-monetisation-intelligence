import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow/latin-700.css";
import "@fontsource/instrument-serif/latin-400.css";
import "./globals.css";

export const metadata = {
  title: "Executive overview | AI Monetisation Intelligence",
  description: "Subscription economics and AI usage for a fictional product, powered by synthetic data.",
};

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}<footer style={{textAlign:"center",padding:"16px"}}><a href="/staff">Staff sign-in / sign-out</a></footer></body></html>;
}
