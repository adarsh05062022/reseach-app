import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Render markdown safely (react-markdown does not execute raw HTML by default). */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-rd">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ ...props }) => (
            <a {...props} target="_blank" rel="noopener noreferrer" />
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
