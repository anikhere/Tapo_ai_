import "./globals.css";

export const metadata = {
  title: "Office AI CCTV | Security Review",
  description: "AI CCTV phone-use alert review, evidence timeline, and employee movement tracking.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
