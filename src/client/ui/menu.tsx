import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Button, type ButtonSize, type ButtonVariant } from './button';
import { cn } from './cn';

/** One choice in a {@link Menu}. */
export interface MenuItem {
  id: string;
  label: string;
  /** A second line under the label, for what the choice does. */
  description?: string;
  disabled?: boolean;
}

/** Props for the One UI menu button. */
export interface MenuProps {
  /** Which edge of the button the list lines up with. Defaults to `end`. */
  align?: 'start' | 'end';
  /** The button's content. */
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  items: MenuItem[];
  /** Shows the button's spinner and keeps the list closed. */
  loading?: boolean;
  /** Called with the chosen item's `id`, after the list closes. */
  onSelect: (id: string) => void;
  size?: ButtonSize;
  variant?: ButtonVariant;
}

/**
 * Renders a button that opens a short list of actions under it.
 *
 * @remarks
 * Use it when one button stands for a few related actions, such as the formats
 * of a download. The list opens under the button rather than in a portal, so an
 * ancestor with `overflow: hidden` clips it. Arrow keys, Home and End move
 * between items, Escape closes the list and returns focus to the button, and a
 * press outside closes it.
 *
 * @example
 * ```tsx
 * import { Menu } from '@tappify/extension-sdk/ui';
 *
 * function Download({ onPick }: { onPick: (format: string) => void }) {
 *   return (
 *     <Menu
 *       items={[
 *         { id: 'pptx', label: 'PowerPoint (.pptx)' },
 *         { id: 'pdf', label: 'PDF', description: 'Best for email.' },
 *       ]}
 *       onSelect={onPick}
 *     >
 *       Download
 *     </Menu>
 *   );
 * }
 * ```
 */
export function Menu({
  align = 'end',
  children,
  className,
  disabled,
  items,
  loading = false,
  onSelect,
  size,
  variant = 'secondary',
}: MenuProps): ReactElement {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  const enabledItems = () =>
    Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)',
      ) ?? [],
    );
  const trigger = () =>
    rootRef.current?.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]');

  useEffect(() => {
    if (!open) return;
    enabledItems()[0]?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (root && !event.composedPath().includes(root)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      setOpen(false);
      trigger()?.focus();
      return;
    }
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    const targets = enabledItems();
    const current = targets.findIndex(item => item === event.target);
    const next = {
      ArrowDown: (current + 1) % targets.length,
      ArrowUp: (current - 1 + targets.length) % targets.length,
      Home: 0,
      End: targets.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    targets[next]?.focus();
  };

  return (
    <div
      className={cn('tap-menu', className)}
      onKeyDown={onKeyDown}
      ref={rootRef}
    >
      <Button
        aria-controls={open ? listId : undefined}
        aria-expanded={open}
        aria-haspopup="menu"
        disabled={disabled}
        loading={loading}
        onClick={() => setOpen(value => !value)}
        size={size}
        variant={variant}
      >
        {children}
        <svg
          aria-hidden="true"
          className="tap-menu__chevron"
          fill="none"
          height="12"
          viewBox="0 0 12 12"
          width="12"
        >
          <path
            d="M3 4.5 6 7.5l3-3"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
        </svg>
      </Button>
      {open && !loading ? (
        <div
          className="tap-menu__list"
          data-align={align}
          id={listId}
          ref={listRef}
          role="menu"
        >
          {items.map(item => (
            <button
              className="tap-menu__item"
              disabled={item.disabled}
              key={item.id}
              onClick={() => {
                setOpen(false);
                trigger()?.focus();
                onSelect(item.id);
              }}
              role="menuitem"
              tabIndex={-1}
              type="button"
            >
              <span className="tap-menu__label">{item.label}</span>
              {item.description ? (
                <span className="tap-menu__description">
                  {item.description}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
