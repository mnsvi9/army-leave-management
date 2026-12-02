import React, { useEffect, useState } from 'react';
import { GripVertical, ChevronLeft, ChevronRight, LayoutGrid, RotateCcw, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// Column spans on the 1 / 2 / 4 column grid (mobile / tablet / desktop).
const SIZES = {
  sm: { label: 'Small', className: '' },
  md: { label: 'Medium', className: 'md:col-span-2' },
  lg: { label: 'Large', className: 'md:col-span-2 xl:col-span-3' },
  full: { label: 'Full width', className: 'md:col-span-2 xl:col-span-4' },
};

function loadLayout(storageKey) {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || {};
  } catch {
    return {};
  }
}

// Merge a saved layout with the current tiles: unknown ids are dropped, new tiles go last.
function resolveLayout(items, saved) {
  const ids = items.map((i) => i.id);
  const order = (saved.order || []).filter((id) => ids.includes(id));
  ids.forEach((id) => !order.includes(id) && order.push(id));
  const sizes = {};
  items.forEach((i) => {
    sizes[i.id] = SIZES[saved.sizes?.[i.id]] ? saved.sizes[i.id] : i.size || 'sm';
  });
  return { order, sizes };
}

/**
 * Dashboard tiles the user can reorder (drag, or the arrow buttons) and resize.
 * items: [{ id, title, size: 'sm' | 'md' | 'lg' | 'full', node }]
 * The layout is saved per dashboard and per user in this browser.
 */
export default function DashboardGrid({ layoutKey, items }) {
  const { user } = useAuth();
  const storageKey = `lms_layout:${layoutKey}:${user?.id ?? 'anon'}`;
  const [layout, setLayout] = useState(() => resolveLayout(items, loadLayout(storageKey)));
  const [editing, setEditing] = useState(false);
  const [dragId, setDragId] = useState(null);

  const itemIds = items.map((i) => i.id).join('|');
  useEffect(() => {
    setLayout((prev) => resolveLayout(items, prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemIds]);

  const save = (next) => {
    setLayout(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  };

  const moveTo = (id, targetIndex) => {
    const order = layout.order.filter((x) => x !== id);
    order.splice(Math.max(0, Math.min(targetIndex, order.length)), 0, id);
    save({ ...layout, order });
  };

  const resetLayout = () => {
    localStorage.removeItem(storageKey);
    setLayout(resolveLayout(items, {}));
  };

  const byId = Object.fromEntries(items.map((i) => [i.id, i]));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {editing && (
          <p className="mr-auto text-xs text-army-dark/70">
            Drag tiles to move them, or use the arrows. Pick a size for each tile.
          </p>
        )}
        {editing && (
          <button
            type="button"
            onClick={resetLayout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-army-gray bg-white text-xs font-semibold text-army-dark hover:bg-[#F6F7F4]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset layout
          </button>
        )}
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          aria-pressed={editing}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            editing
              ? 'bg-army-mossDark text-white hover:bg-army-dark'
              : 'border border-army-gray bg-white text-army-dark hover:bg-[#F6F7F4]'
          }`}
        >
          {editing ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />}
          {editing ? 'Done' : 'Customize layout'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 grid-flow-row-dense gap-4">
        {layout.order.map((id, index) => {
          const item = byId[id];
          if (!item) return null;
          const size = layout.sizes[id];
          return (
            <div
              key={id}
              draggable={editing}
              onDragStart={(e) => {
                setDragId(id);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                if (!editing || !dragId) return;
                e.preventDefault();
                if (dragId !== id) moveTo(dragId, index);
              }}
              onDragEnd={() => setDragId(null)}
              className={`relative min-w-0 ${SIZES[size].className} ${
                editing ? 'rounded-2xl outline-2 outline-dashed outline-offset-4 outline-army-reseda/60 cursor-move' : ''
              } ${dragId === id ? 'opacity-50' : ''}`}
            >
              {editing && (
                <div className="absolute -top-3 right-3 z-10 flex items-center gap-1 rounded-lg bg-army-dark text-white px-1.5 py-1 shadow-md">
                  <GripVertical className="w-4 h-4 text-army-moss" aria-hidden="true" />
                  <span className="text-2xs font-semibold px-1 max-w-[9rem] truncate">{item.title}</span>
                  <button
                    type="button"
                    onClick={() => moveTo(id, index - 1)}
                    disabled={index === 0}
                    aria-label={`Move ${item.title} earlier`}
                    className="p-0.5 rounded hover:bg-white/15 disabled:opacity-30"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveTo(id, index + 1)}
                    disabled={index === layout.order.length - 1}
                    aria-label={`Move ${item.title} later`}
                    className="p-0.5 rounded hover:bg-white/15 disabled:opacity-30"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <select
                    value={size}
                    onChange={(e) => save({ ...layout, sizes: { ...layout.sizes, [id]: e.target.value } })}
                    aria-label={`Size of ${item.title}`}
                    className="bg-army-dark text-2xs font-semibold border border-white/25 rounded px-1 py-0.5"
                  >
                    {Object.entries(SIZES).map(([key, s]) => (
                      <option key={key} value={key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className={`h-full [&>*]:h-full ${editing ? 'pointer-events-none select-none' : ''}`}>
                {item.node}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
