import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
} from 'react';
import { cn } from './cn';

/** One choice in a {@link SelectMenu}. */
export interface SelectMenuOption<T extends string = string> {
  value: T;
  label: string;
  /** A second line under the label, for what the choice means. */
  description?: string;
  disabled?: boolean;
}

/** Props for the One UI dropdown. */
export interface SelectMenuProps<T extends string = string> {
  /** Names the dropdown for assistive technology when it has no `label`. */
  'aria-label'?: string;
  /** Which edge of the button the list lines up with. Defaults to `start`. */
  align?: 'start' | 'end';
  className?: string;
  disabled?: boolean;
  id?: string;
  /** Shown before the chosen value, as in "Period: Last 30 days". */
  label?: string;
  /** Called with the chosen option's `value`, after the list closes. */
  onChange: (value: T) => void;
  options: readonly SelectMenuOption<T>[];
  /** Shown when `value` matches no option. */
  placeholder?: string;
  value: T | null;
}

/**
 * Renders a dropdown that picks one value from a short list.
 *
 * @remarks
 * Use it for a setting with a handful of choices, such as a period or a sort
 * order. For a list of actions use `Menu`; inside a form built from native
 * controls use `Select`. The list opens under the button rather than in a
 * portal, so an ancestor with `overflow: hidden` clips it. It opens on the
 * chosen option; arrow keys, Home and End move between options, Escape closes
 * the list and returns focus to the button, and a press outside closes it.
 *
 * @example
 * ```tsx
 * import { useState } from 'react';
 * import { SelectMenu } from '@tappify/extension-sdk/ui';
 *
 * function Period() {
 *   const [period, setPeriod] = useState<'30d' | '90d'>('30d');
 *   return (
 *     <SelectMenu
 *       label="Period"
 *       onChange={setPeriod}
 *       options={[
 *         { value: '30d', label: 'Last 30 days' },
 *         { value: '90d', label: 'Last 90 days' },
 *       ]}
 *       value={period}
 *     />
 *   );
 * }
 * ```
 */
export function SelectMenu<T extends string = string>({
  'aria-label': ariaLabel,
  align = 'start',
  className,
  disabled,
  id,
  label,
  onChange,
  options,
  placeholder,
  value,
}: SelectMenuProps<T>): ReactElement {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();
  const current = options.find(option => option.value === value);

  const enabledOptions = () =>
    Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="option"]:not(:disabled)',
      ) ?? [],
    );

  useEffect(() => {
    if (!open) return;
    const targets = enabledOptions();
    (
      targets.find(option => option.getAttribute('aria-selected') === 'true') ??
      targets[0]
    )?.focus();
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
      triggerRef.current?.focus();
      return;
    }
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    const targets = enabledOptions();
    const position = targets.findIndex(option => option === event.target);
    const next = {
      ArrowDown: (position + 1) % targets.length,
      ArrowUp: (position - 1 + targets.length) % targets.length,
      Home: 0,
      End: targets.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    targets[next]?.focus();
  };

  return (
    <div
      className={cn('tap-select-menu', className)}
      onKeyDown={onKeyDown}
      ref={rootRef}
    >
      <button
        aria-controls={open ? listId : undefined}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={label ? undefined : ariaLabel}
        className="tap-select-menu__trigger"
        data-placeholder={current ? undefined : ''}
        disabled={disabled}
        id={id}
        onClick={() => setOpen(shown => !shown)}
        ref={triggerRef}
        type="button"
      >
        <span className="tap-select-menu__value">
          {label ? (
            <span className="tap-select-menu__prefix">{label}: </span>
          ) : null}
          {current?.label ?? placeholder}
        </span>
        <svg
          aria-hidden="true"
          className="tap-select-menu__chevron"
          fill="none"
          height="16"
          viewBox="0 0 16 16"
          width="16"
        >
          <path
            d="m4 6 4 4 4-4"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
        </svg>
      </button>
      {open ? (
        <div
          aria-label={label ?? ariaLabel}
          className="tap-select-menu__list"
          data-align={align}
          id={listId}
          ref={listRef}
          role="listbox"
        >
          {options.map(option => (
            <button
              aria-selected={option.value === value}
              className="tap-select-menu__option"
              disabled={option.disabled}
              key={option.value}
              onClick={() => {
                setOpen(false);
                triggerRef.current?.focus();
                if (option.value !== value) onChange(option.value);
              }}
              role="option"
              tabIndex={-1}
              type="button"
            >
              <span className="tap-select-menu__text">
                <span className="tap-select-menu__label">{option.label}</span>
                {option.description ? (
                  <span className="tap-select-menu__description">
                    {option.description}
                  </span>
                ) : null}
              </span>
              {option.value === value ? (
                <svg
                  aria-hidden="true"
                  className="tap-select-menu__check"
                  fill="none"
                  height="16"
                  viewBox="0 0 16 16"
                  width="16"
                >
                  <path
                    d="m3.5 8.5 3 3 6-7"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.5"
                  />
                </svg>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
