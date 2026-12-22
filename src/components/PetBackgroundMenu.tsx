import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';
import { WALLPAPERS } from '../wallpapers';
import {
  PET_BACKGROUND_STYLES,
  readImageFileAsDataUrl,
  type PetBackgroundChoice,
  type PetBackgroundStyleId,
} from '../petBackground';

interface PetBackgroundMenuProps {
  /** Viewport coordinates of the right-click that opened the menu. */
  position: { x: number; y: number };
  choice: PetBackgroundChoice | null;
  ariaLabel: string;
  uploadLabel: string;
  getBgLabel: (style: PetBackgroundStyleId) => string;
  /** Closes the menu; called for dismissal only, never for a selection. */
  onClose: () => void;
  onSelect: (choice: PetBackgroundChoice) => void;
}

interface MenuItem {
  id: string;
  label: string;
  active: boolean;
  image?: string;
  run: () => void;
}

const EDGE_PADDING = 8;

/**
 * Right-click background menu of the pet page in a plain browser.
 *
 * Visual language mirrors `OptionMenu` (the studio's dropdown), but it is
 * anchored at the pointer instead of a trigger button and is portaled to the
 * body so the stage's clipping and stacking never touch it.
 */
export const PetBackgroundMenu: React.FC<PetBackgroundMenuProps> = ({
  position,
  choice,
  ariaLabel,
  uploadLabel,
  getBgLabel,
  onClose,
  onSelect,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const menuId = useId();
  const [pos, setPos] = useState(position);

  useLayoutEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const x = Math.max(
      EDGE_PADDING,
      Math.min(position.x, window.innerWidth - rect.width - EDGE_PADDING),
    );
    const y = Math.max(
      EDGE_PADDING,
      Math.min(position.y, window.innerHeight - rect.height - EDGE_PADDING),
    );
    setPos({ x, y });
  }, [position]);

  useLayoutEffect(() => {
    const buttons = rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]');
    if (!buttons?.length) return;
    const active = Array.from(buttons).find(
      (button) => button.getAttribute('aria-checked') === 'true',
    );
    (active ?? buttons[0]).focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) onClose();
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [onClose]);

  const customImageThumb = choice?.kind === 'image' ? choice.dataUrl : undefined;
  const items: MenuItem[] = [
    ...PET_BACKGROUND_STYLES.map((style) => ({
      id: `style-${style}`,
      label: getBgLabel(style),
      active: choice?.kind === 'style' && choice.style === style,
      run: () => onSelect({ kind: 'style', style }),
    })),
    ...WALLPAPERS.map((wallpaper) => ({
      id: `wallpaper-${wallpaper.id}`,
      label: wallpaper.label,
      image: wallpaper.url,
      active: choice?.kind === 'wallpaper' && choice.id === wallpaper.id,
      run: () => onSelect({ kind: 'wallpaper', id: wallpaper.id }),
    })),
    {
      id: 'upload',
      label: uploadLabel,
      active: Boolean(customImageThumb),
      // The menu stays open while the file dialog is up: the input lives here.
      run: () => fileInput.current?.click(),
      ...(customImageThumb ? { image: customImageThumb } : {}),
    },
  ];

  const onFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const dataUrl = await readImageFileAsDataUrl(file);
    // An undecodable file is ignored; the dialog already filters to images.
    if (dataUrl) onSelect({ kind: 'image', dataUrl });
  };

  return createPortal(
    <div
      ref={rootRef}
      id={menuId}
      role="menu"
      aria-label={ariaLabel}
      onKeyDown={(event) => {
        if (event.key === 'Tab') {
          onClose();
          return;
        }
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
          return;
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const buttons = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'),
        );
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : (index + step + buttons.length) % buttons.length;
        buttons[next]?.focus();
      }}
      onContextMenu={(event) => event.stopPropagation()}
      // The stage's pointer handlers run for portal children too: a left-click
      // on an item over the character would capture the pointer on the stage
      // and steal the click from this menu.
      onPointerDown={(event) => event.stopPropagation()}
      className="fixed z-50 min-w-44 max-h-[calc(100dvh-16px)] studio-scroll overflow-y-auto overscroll-contain p-1.5 rounded-[16px] hig-material flex flex-col gap-0.5"
      style={{ left: pos.x, top: pos.y, boxShadow: 'var(--hig-shadow-lg)' }}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitemradio"
          tabIndex={-1}
          aria-checked={item.active}
          onClick={() => item.run()}
          className="md3-interactive w-full shrink-0 min-h-10 pointer-coarse:min-h-11 px-2.5 rounded-[10px] text-[12.5px] font-medium flex items-center justify-between gap-3 cursor-pointer whitespace-nowrap"
          style={{
            background: item.active ? 'var(--md-sys-color-primary-container)' : 'transparent',
            color: item.active
              ? 'var(--md-sys-color-on-primary-container)'
              : 'var(--md-sys-color-on-surface)',
          }}
        >
          {item.image && (
            <span
              aria-hidden
              className="size-4 shrink-0 rounded-md border border-[var(--md-sys-color-outline-variant)] bg-cover bg-center"
              style={{ backgroundImage: `url(${item.image})` }}
            />
          )}
          <span className="flex-1 text-start">{item.label}</span>
          {item.active && <Check className="w-3.5 h-3.5 shrink-0" />}
        </button>
      ))}
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={onFileChange}
      />
    </div>,
    document.body,
  );
};
