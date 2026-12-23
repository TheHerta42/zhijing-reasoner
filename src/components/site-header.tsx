import Link from "next/link";

const links = [
  { href: "/", label: "推理台" },
  { href: "/experiments", label: "对比实验" },
  { href: "/graph", label: "知识图谱" },
  { href: "/method", label: "方法说明" },
];

export function SiteHeader() {
  return (
    <header className="border-b border-[#d9e2ec] bg-[#f7f4ee]/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/" className="flex items-baseline gap-3">
          <span className="font-serif text-2xl tracking-wide text-[#1d3557]">知径</span>
          <span className="text-sm text-[#52606d]">多跳推理与幻觉抑制</span>
        </Link>
        <nav className="flex flex-wrap gap-2">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-full border border-[#d9e2ec] bg-white px-3 py-1 text-sm text-[#1d3557] hover:border-[#1d3557]"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
