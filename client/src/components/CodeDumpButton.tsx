import { useState, useEffect, useMemo } from "react";



interface FileNode {
  path: string;
  name: string;
  content?: string;
  children?: FileNode[];
  checked: boolean;
  lineCount?: number;
}

export function CodeDumpButton() {
  const [isOpen, setIsOpen] = useState(false);
  const [tree, setTree] = useState<FileNode[]>([]);
  const [asciiTree, setAsciiTree] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  
  const [position, setPosition] = useState(() => {
    const saved = localStorage.getItem('codeDumpButtonPos');
    return saved ? JSON.parse(saved) : { x: 16, y: 16 }; // bottom-right offset
  });
  const [isDragging, setIsDragging] = useState(false);

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    e.preventDefault();
  };

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const x = window.innerWidth - e.clientX - 20;
      const y = window.innerHeight - e.clientY - 20;
      setPosition({ x: Math.max(0, x), y: Math.max(0, y) });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      localStorage.setItem('codeDumpButtonPos', JSON.stringify(position));
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, position]);

  useEffect(() => {
    if (!isOpen) return;

    const modules = import.meta.glob(
      "/src/**/*.{ts,tsx,js,jsx,json,css,html,md,txt}",
      {
        query: "?raw",
        import: "default",
        eager: true,
      },
    );

    const root: FileNode[] = [];

    Object.keys(modules)
      .sort()
      .forEach((fullPath) => {
        const path = fullPath.replace("/src", "src");
        const content = modules[fullPath] as string;
        const parts = path.split("/");
        let current = root;

        parts.forEach((part, i) => {
          if (part === "") return;
          let node = current.find((n) => n.name === part);
          if (!node) {
            const isFile = i === parts.length - 1;
            node = {
              path: parts.slice(0, i + 1).join("/"),
              name: part,
              checked: true,
              children: isFile ? undefined : [],
              content: isFile ? content : undefined,
              lineCount: isFile ? content.split("\n").length : undefined,
            };
            current.push(node);
          }
          if (node.children) current = node.children;
        });
      });

    const generateAscii = (nodes: FileNode[], prefix = ""): string => {
      let result = "";
      nodes.forEach((node, i) => {
        const isLast = i === nodes.length - 1;
        const connector = isLast ? "└── " : "├── ";
        const lineInfo = node.lineCount ? ` (${node.lineCount} lines)` : "";
        result += `${prefix}${connector}${node.name}${lineInfo}\n`;
        if (node.children) {
          const childPrefix = prefix + (isLast ? "    " : "│   ");
          result += generateAscii(node.children, childPrefix);
        }
      });
      return result;
    };

    setTree(root);
    setAsciiTree("src/\n" + generateAscii(root));
  }, [isOpen]);

  const stats = useMemo(() => {
    let fileCount = 0;
    let lineCount = 0;
    const countSelected = (nodes: FileNode[]) => {
      nodes.forEach((node) => {
        if (node.checked && node.content) {
          fileCount++;
          lineCount += node.lineCount || 0;
        }
        if (node.children) countSelected(node.children);
      });
    };
    countSelected(tree);
    return { fileCount, lineCount };
  }, [tree]);

  const toggle = (node: FileNode, checked: boolean) => {
    node.checked = checked;
    node.children?.forEach((child) => toggle(child, checked));
    setTree([...tree]);
  };

  const selectAll = (checked: boolean) => {
    tree.forEach((node) => toggle(node, checked));
  };

  const copySelected = async () => {
    const selected: string[] = [];
    const collect = (nodes: FileNode[]) => {
      nodes.forEach((node) => {
        if (node.checked && node.content) {
          const lines = node.lineCount || 0;
          selected.push(
            `┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
              `┃ FILE: ${node.path} (${lines} lines)\n` +
              `┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
              `${node.content.trim()}\n`,
          );
        }
        if (node.children) collect(node.children);
      });
    };
    collect(tree);

    const timestamp = new Date().toISOString().split("T")[0];
    const finalOutput =
      `╔══════════════════════════════════════════════════════════════╗\n` +
      `║  AI Collab - Full Source Code Dump                           ║\n` +
      `║  Generated: ${timestamp}                                     ║\n` +
      `║  Files: ${stats.fileCount.toString().padEnd(6)} Lines: ${stats.lineCount.toString().padEnd(20)}║\n` +
      `╚══════════════════════════════════════════════════════════════╝\n\n` +
      `📁 PROJECT STRUCTURE\n` +
      `${"─".repeat(50)}\n` +
      asciiTree +
      `\n${"─".repeat(50)}\n` +
      `📄 SOURCE FILES\n` +
      `${"─".repeat(50)}\n\n` +
      selected.join("\n\n") +
      `\n╔══════════════════════════════════════════════════════════════╗\n` +
      `║  END OF DUMP - ${stats.fileCount} files, ${stats.lineCount} total lines${" ".repeat(Math.max(0, 22 - stats.lineCount.toString().length - stats.fileCount.toString().length))}║\n` +
      `╚══════════════════════════════════════════════════════════════╝`;

    await navigator.clipboard.writeText(finalOutput);
    setCopyStatus(
      `Copied ${stats.fileCount} files (${stats.lineCount.toLocaleString()} lines)`,
    );
    setTimeout(() => setCopyStatus(""), 4000);
  };

  if (!isOpen) {
    return (
      //SOURCE DUMP BUTTON
      <button
        onMouseDown={handleMouseDown}
        onClick={() => !isDragging && setIsOpen(true)}
        style={{ right: position.x, bottom: position.y }}
        className="fixed  z-[9999] 
                   cursor-grab active:cursor-grabbing
                   flex items-center gap-2 
                   px-3 py-2
                   bg-gradient-to-r from-amber-900 to-amber-800 
                   hover:from-amber-800 hover:to-amber-700 
                   active:from-amber-950 active:to-amber-900
                   text-amber-300 font-bold text-xs 
                   rounded-full 
                   shadow-2xl 
                   border-2 border-amber-600 
                   hover:border-amber-400 
                   transition-all 
                   hover:scale-105 
                   active:scale-95"
        title="View & Export Full Source Code"
      >
        {"</>"} 
      </button>
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-95 z-[9999] flex items-center justify-center p-4 font-mono text-sm">
      <div className="bg-gray-900 border-2 border-amber-600 rounded-xl max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
        <div className="p-4 bg-gradient-to-r from-amber-900 to-amber-800 text-white flex justify-between items-center">
          <div>
            <h2 className="font-bold text-xl">Source Code Export</h2>
            <p className="text-amber-200 text-sm">
              Select files to copy to clipboard
            </p>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            className="text-white text-3xl hover:text-red-400 transition-colors px-2"
          >
            ×
          </button>
        </div>

        <div className="p-4 bg-black text-green-400 overflow-y-auto max-h-48 border-b border-amber-700">
          <pre className="text-xs text-left whitespace-pre">
            {asciiTree || "Loading file tree..."}
          </pre>
        </div>

        <div className="p-3 bg-gray-800 border-b border-amber-700 flex items-center justify-between">
          <div className="flex gap-3">
            <button
              onClick={() => selectAll(true)}
              className="px-4 py-2 bg-green-700 hover:bg-green-600 text-white rounded text-sm transition-colors"
            >
              Select All
            </button>
            <button
              onClick={() => selectAll(false)}
              className="px-4 py-2 bg-red-700 hover:bg-red-600 text-white rounded text-sm transition-colors"
            >
              Deselect All
            </button>
          </div>
          <div className="text-gray-400 text-sm">
            {stats.fileCount} files selected ({stats.lineCount.toLocaleString()}{" "}
            lines)
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 bg-gray-800 min-h-0">
          {tree.map((node) => (
            <FileNodeComponent
              key={node.path}
              node={node}
              depth={0}
              toggle={toggle}
            />
          ))}
        </div>

        <div className="p-4 bg-black border-t-2 border-amber-600 flex justify-between items-center gap-4">
          <button
            onClick={copySelected}
            disabled={stats.fileCount === 0}
            className="px-8 py-3 bg-amber-600 hover:bg-amber-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-bold rounded-lg text-lg transition-all"
          >
            Copy to Clipboard
          </button>
          {copyStatus && (
            <span className="text-green-400 font-bold animate-pulse">
              {copyStatus}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function FileNodeComponent({
  node,
  depth,
  toggle,
}: {
  node: FileNode;
  depth: number;
  toggle: (n: FileNode, c: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(depth < 2);
  const hasChildren = !!node.children?.length;

  return (
    <div style={{ marginLeft: `${depth * 16}px` }}>
      <div className="flex items-center gap-2 hover:bg-gray-700 rounded px-2 py-1">
        {hasChildren ? (
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-amber-400 w-5 text-center"
          >
            {expanded ? "▼" : "▶"}
          </button>
        ) : (
          <span className="w-5 text-center text-gray-600">─</span>
        )}
        <input
          type="checkbox"
          checked={node.checked}
          onChange={(e) => toggle(node, e.target.checked)}
          className="w-4 h-4 accent-amber-600 rounded cursor-pointer"
        />
        <span
          className={
            hasChildren ? "text-amber-400 font-semibold" : "text-gray-300"
          }
        >
          {hasChildren ? "📁 " : "📄 "}
          {node.name}
        </span>
        {node.lineCount && (
          <span className="text-gray-500 text-xs ml-2">
            {node.lineCount} lines
          </span>
        )}
      </div>
      {hasChildren &&
        expanded &&
        node.children!.map((child) => (
          <FileNodeComponent
            key={child.path}
            node={child}
            depth={depth + 1}
            toggle={toggle}
          />
        ))}
    </div>
  );
}
