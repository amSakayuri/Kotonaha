import Link from "next/link";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

/*
 * Server-rendered Markdown (CommonMark + GFM). Raw HTML in the source is not rendered
 * (react-markdown escapes it), so author content cannot inject scripts.
 */

const components: Components = {
  table({ children }) {
    return (
      <div className="overflow-x-auto">
        <table>{children}</table>
      </div>
    );
  },
  a({ href = "", children, node: _node, ...rest }) {
    void _node;
    const external = /^https?:\/\//.test(href);
    if (!external && href.startsWith("/")) {
      return (
        <Link href={href} {...rest}>
          {children}
        </Link>
      );
    }
    return (
      <a
        href={href}
        {...rest}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {children}
        {external && (
          <span aria-hidden className="ml-0.5 font-mono text-[0.75em]">
            ↗
          </span>
        )}
      </a>
    );
  },
};

export function Markdown({
  source,
  className,
  lang,
}: {
  source: string;
  className?: string;
  lang?: string;
}) {
  return (
    <div className={className} lang={lang}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {source}
      </ReactMarkdown>
    </div>
  );
}
