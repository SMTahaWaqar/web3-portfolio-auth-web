import "./globals.css";

export const metadata = {
  title: "Web3 Portoflio",
  description: "Wallet login + portfolio",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
