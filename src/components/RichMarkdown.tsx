import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CodeBlockProps {
  language: string;
  code: string;
}

const CODE_KEYWORDS = new Set([
  // JS / TS
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do', 'switch',
  'case', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'new', 'class', 'extends',
  'implements', 'interface', 'type', 'enum', 'import', 'export', 'from', 'default', 'async',
  'await', 'typeof', 'instanceof', 'in', 'of', 'void', 'null', 'undefined', 'true', 'false',
  'this', 'super', 'public', 'private', 'protected', 'static', 'readonly', 'abstract', 'as',
  // Java / C / C++
  'package', 'final', 'synchronized', 'volatile', 'native', 'boolean', 'byte', 'char', 'short',
  'int', 'long', 'float', 'double', 'String', 'Object', 'System', 'out', 'struct', 'typedef',
  'sizeof', 'include', 'define', 'namespace', 'using', 'template', 'typename', 'virtual',
  'override', 'nullptr', 'cout', 'cin', 'endl', 'vector', 'auto', 'std',
  // Python
  'def', 'elif', 'lambda', 'pass', 'yield', 'with', 'global', 'nonlocal', 'assert', 'del',
  'raise', 'and', 'or', 'not', 'is', 'None', 'True', 'False', 'self', 'print',
  // SQL / Bash
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'JOIN',
  'LEFT', 'RIGHT', 'INNER', 'ON', 'GROUP', 'ORDER', 'BY', 'LIMIT', 'CREATE', 'TABLE', 'ALTER',
  'DROP', 'AND', 'OR', 'NOT', 'NULL', 'AS', 'echo', 'fi', 'then', 'done', 'esac',
]);

function highlightCodeLine(line: string, language: string, lineIdx: number): React.ReactNode {
  const lang = language.toLowerCase();
  const isMarkup = lang === 'html' || lang === 'xml' || lang === 'svg';
  const tokenRegex = isMarkup
    ? /(<!--[\s\S]*?-->|<\/?[a-zA-Z][a-zA-Z0-9-]*|\/?>|"[^"]*"|'[^']*'|[a-zA-Z-]+(?==))/g
    : /(\/\/.*$|#.*$|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tKey = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];

    if (
      token.startsWith('//') ||
      token.startsWith('/*') ||
      token.startsWith('<!--') ||
      (token.startsWith('#') && !isMarkup && lang !== 'c' && lang !== 'cpp' && lang !== 'c++')
    ) {
      nodes.push(
        <span key={`${lineIdx}-${tKey++}`} className="text-slate-500 italic">
          {token}
        </span>,
      );
    } else if (token.startsWith('"') || token.startsWith("'") || token.startsWith('`')) {
      nodes.push(
        <span key={`${lineIdx}-${tKey++}`} className="text-emerald-300">
          {token}
        </span>,
      );
    } else if (/^\d/.test(token)) {
      nodes.push(
        <span key={`${lineIdx}-${tKey++}`} className="text-amber-300">
          {token}
        </span>,
      );
    } else if (isMarkup && (token.startsWith('<') || token === '>' || token === '/>')) {
      nodes.push(
        <span key={`${lineIdx}-${tKey++}`} className="text-red-300">
          {token}
        </span>,
      );
    } else if (isMarkup && line[match.index + token.length] === '=') {
      nodes.push(
        <span key={`${lineIdx}-${tKey++}`} className="text-amber-300">
          {token}
        </span>,
      );
    } else if (CODE_KEYWORDS.has(token) || CODE_KEYWORDS.has(token.toUpperCase()) && lang === 'sql') {
      nodes.push(
        <span key={`${lineIdx}-${tKey++}`} className="text-cyan-300 font-medium">
          {token}
        </span>,
      );
    } else if (/^[A-Z][A-Za-z0-9_]+$/.test(token)) {
      nodes.push(
        <span key={`${lineIdx}-${tKey++}`} className="text-amber-200">
          {token}
        </span>,
      );
    } else {
      nodes.push(token);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes;
}

const CodeBlock: React.FC<CodeBlockProps> = React.memo(({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const lines = code.split('\n');

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-cyan-400/25 bg-[#03070d]">
      <div className="flex items-center justify-between px-3.5 py-2 bg-white/[0.04] border-b border-white/10">
        <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-300 hover:text-white cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy code'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto overscroll-x-contain text-xs sm:text-[13px] leading-relaxed font-mono text-slate-100">
        <code>
          {lines.map((line, i) => (
            <React.Fragment key={i}>
              {highlightCodeLine(line, language, i)}
              {i < lines.length - 1 ? '\n' : ''}
            </React.Fragment>
          ))}
        </code>
      </pre>
    </div>
  );
});
CodeBlock.displayName = 'CodeBlock';

function renderInline(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-cyan-500/15 border border-cyan-400/20 text-cyan-200 font-mono text-[0.88em]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={key++} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={key++} className="italic text-slate-200">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

interface RichMarkdownProps {
  content: string;
}

export const RichMarkdown: React.FC<RichMarkdownProps> = React.memo(({ content }) => {
  const segments: Array<{ type: 'text' | 'code'; content: string; language?: string }> = [];
  const fenceRegex = /```([a-zA-Z0-9_+#.-]*)\n([\s\S]*?)```/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ type: 'text', content: content.slice(lastIdx, match.index) });
    }
    segments.push({
      type: 'code',
      language: match[1] || 'code',
      content: match[2].replace(/\n$/, ''),
    });
    lastIdx = fenceRegex.lastIndex;
  }

  // Gracefully render an in-progress fenced code block while streaming
  if (lastIdx < content.length) {
    const tail = content.slice(lastIdx);
    const openMatch = /^([\s\S]*?)```([a-zA-Z0-9_+#.-]*)\n([\s\S]*)$/.exec(tail);
    if (openMatch) {
      if (openMatch[1]) {
        segments.push({ type: 'text', content: openMatch[1] });
      }
      segments.push({
        type: 'code',
        language: openMatch[2] || 'code',
        content: openMatch[3],
      });
    } else {
      segments.push({ type: 'text', content: tail });
    }
  }

  return (
    <div className="space-y-2 break-words">
      {segments.map((seg, sIdx) => {
        if (seg.type === 'code') {
          return <CodeBlock key={sIdx} language={seg.language || 'code'} code={seg.content} />;
        }

        const lines = seg.content.split('\n');
        const blocks: React.ReactNode[] = [];
        let listItems: string[] = [];
        let orderedItems: string[] = [];
        let bKey = 0;

        const flushLists = () => {
          if (listItems.length > 0) {
            blocks.push(
              <ul key={bKey++} className="list-disc list-inside space-y-1 pl-1 text-slate-100">
                {listItems.map((item, idx) => (
                  <li key={idx}>{renderInline(item)}</li>
                ))}
              </ul>,
            );
            listItems = [];
          }
          if (orderedItems.length > 0) {
            blocks.push(
              <ol key={bKey++} className="list-decimal list-inside space-y-1 pl-1 text-slate-100">
                {orderedItems.map((item, idx) => (
                  <li key={idx}>{renderInline(item)}</li>
                ))}
              </ol>,
            );
            orderedItems = [];
          }
        };

        for (const rawLine of lines) {
          const line = rawLine.trimEnd();
          if (!line.trim()) {
            flushLists();
            continue;
          }
          if (/^###\s+/.test(line)) {
            flushLists();
            blocks.push(
              <h4 key={bKey++} className="text-sm font-bold text-amber-300 pt-1">
                {renderInline(line.replace(/^###\s+/, ''))}
              </h4>,
            );
          } else if (/^##\s+/.test(line)) {
            flushLists();
            blocks.push(
              <h3 key={bKey++} className="text-base font-bold text-white pt-1.5">
                {renderInline(line.replace(/^##\s+/, ''))}
              </h3>,
            );
          } else if (/^#\s+/.test(line)) {
            flushLists();
            blocks.push(
              <h2 key={bKey++} className="text-lg font-bold text-amber-200 pt-1.5">
                {renderInline(line.replace(/^#\s+/, ''))}
              </h2>,
            );
          } else if (/^[-*•]\s+/.test(line.trimStart())) {
            if (orderedItems.length > 0) flushLists();
            listItems.push(line.trimStart().replace(/^[-*•]\s+/, ''));
          } else if (/^\d+\.\s+/.test(line.trimStart())) {
            if (listItems.length > 0) flushLists();
            orderedItems.push(line.trimStart().replace(/^\d+\.\s+/, ''));
          } else {
            flushLists();
            blocks.push(
              <p key={bKey++} className="leading-relaxed text-slate-100">
                {renderInline(line)}
              </p>,
            );
          }
        }
        flushLists();

        return <div key={sIdx} className="space-y-1.5">{blocks}</div>;
      })}
    </div>
  );
});
RichMarkdown.displayName = 'RichMarkdown';
