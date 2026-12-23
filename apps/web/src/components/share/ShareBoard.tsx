import { useLayoutEffect, useRef } from 'react';
import QRCode from 'react-qr-code';
import { QR_INK } from './cardStream';

/** The code grows to fill the window, so a whole room can scan it. */
export function ShareBoard({
  url,
  text,
  name,
  from,
  m,
  onClose,
}: {
  url: string;
  /** Written under the code. */
  text: string;
  name: string;
  /** Where the small code is, for the large one to grow from. */
  from?: DOMRect;
  m: number;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const origin = useRef({ from, m });
  useLayoutEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    const { from: start, m: speed } = origin.current;
    const end = picture.current?.getBoundingClientRect();
    if (!start || !speed || !end?.width) return;
    picture.current?.animate(
      [
        {
          transformOrigin: 'left top',
          transform: `translate(${start.left - end.left}px, ${start.top - end.top}px) scale(${start.width / end.width})`,
        },
        { transformOrigin: 'left top', transform: 'none' },
      ],
      { duration: 320 * speed, easing: 'cubic-bezier(.3, 1.15, .4, 1)' },
    );
  }, []);
  return (
    <dialog
      ref={dialog}
      className="share-board"
      aria-label={`QR code for ${name}`}
      onClose={onClose}
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        event.preventDefault();
        onClose();
      }}
    >
      <div ref={picture} className="share-qr">
        <QRCode
          value={url}
          size={512}
          level="M"
          bgColor="#ffffff"
          fgColor={QR_INK}
          style={{ width: '100%', height: '100%' }}
        />
      </div>
      <p>{text}</p>
    </dialog>
  );
}
