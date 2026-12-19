// Required elements are created by the template before the component is mounted.
export function required<K extends keyof HTMLElementTagNameMap>(
  root: ParentNode,
  selector: K
): HTMLElementTagNameMap[K]
export function required<T extends Element = HTMLElement>(root: ParentNode, selector: string): T
export function required(root: ParentNode, selector: string) {
  const element = root.querySelector(selector)
  if (!element) throw new Error('Missing element: ' + selector)
  return element
}
