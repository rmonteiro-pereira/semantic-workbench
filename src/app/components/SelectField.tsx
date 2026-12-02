import { useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref, type RefObject, type SelectHTMLAttributes } from 'react';
import './select-field.css';

type SelectProps = {
  children: ReactNode;
  /** Reaches the select element itself, for focus or measurement by the screen that owns it. */
  ref?: Ref<HTMLSelectElement>;
} & SelectHTMLAttributes<HTMLSelectElement>;

type SelectFieldProps = SelectProps & { label: string };

/** The width the select takes when nothing limits it: its widest option plus its arrow and padding. */
function naturalWidth(element: HTMLSelectElement): number {
  const { width, maxWidth } = element.style;
  element.style.width = 'max-content';
  element.style.maxWidth = 'none';
  const natural = element.offsetWidth;
  element.style.width = width;
  element.style.maxWidth = maxWidth;
  return natural;
}

/** The chosen option's text when the select is too narrow to show it whole, or an empty string. */
function useCutChoice(select: RefObject<HTMLSelectElement | null>, value: unknown): string {
  const [cut, setCut] = useState('');
  useLayoutEffect(() => {
    const element = select.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const context = document.createElement('canvas').getContext('2d');
      if (!context) return;
      context.font = getComputedStyle(element).font;
      const chosen = element.selectedOptions[0]?.text ?? '';
      const widest = Math.max(0, ...Array.from(element.options, option => context.measureText(option.text).width));
      // The arrow and padding are read from the select itself rather than guessed, so a select
      // already wide enough for its value never writes the value out a second time.
      const arrowAndPadding = naturalWidth(element) - widest;
      const fits = context.measureText(chosen).width + arrowAndPadding <= element.offsetWidth + 1;
      setCut(fits ? '' : chosen);
    };
    measure();
    // The chosen text also changes when the person picks another option of an uncontrolled select, or when
    // the options arrive after the value.
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    const options = new MutationObserver(measure);
    options.observe(element, { childList: true, subtree: true, characterData: true });
    element.addEventListener('change', measure);
    return () => {
      observer.disconnect();
      options.disconnect();
      element.removeEventListener('change', measure);
    };
  }, [select, value]);
  return cut;
}

/** Passes the select element to the screen's own ref as well as to the measurement. */
function shareElement(own: RefObject<HTMLSelectElement | null>, outer: Ref<HTMLSelectElement> | undefined) {
  return (element: HTMLSelectElement | null) => {
    own.current = element;
    if (typeof outer === 'function') outer(element);
    else if (outer) outer.current = element;
  };
}

/**
 * The app's one dropdown control, for a screen that draws its own label around it: a native select,
 * kept for keyboard and screen-reader use, in the app's look. A native select cannot wrap its chosen
 * text, so when the control is narrower than that text the whole value is written out under it
 * instead of being left cut at the arrow.
 */
export function Select({ children, ref, className = '', ...select }: SelectProps) {
  const element = useRef<HTMLSelectElement>(null);
  const cutChoice = useCutChoice(element, select.value);
  return (
    <>
      <select ref={shareElement(element, ref)} className={`select-control ${className}`.trim()} {...select}>
        {children}
      </select>
      {cutChoice && (
        <span className="select-field-choice" aria-hidden="true">
          {cutChoice}
        </span>
      )}
    </>
  );
}

/**
 * The app's one dropdown with its label above it, labelled by reference instead of wrapping it.
 */
// Labelling by reference keeps the chosen option out of the select's name: a label wrapped around a select
// adds the option to it ("Role Viewer"). Screens whose own label wraps the control use Select and keep that.
export function SelectField({ label, children, ...select }: SelectFieldProps) {
  const id = useId();
  return (
    <div className="select-field">
      <label htmlFor={id}>{label}</label>
      <Select id={id} {...select}>
        {children}
      </Select>
    </div>
  );
}
