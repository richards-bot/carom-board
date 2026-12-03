import { byId } from './ui';

const OPEN_CLASS = 'is-drawer-open';

/**
 * Non-modal settings drawer: the board stays playable beside it, so focus is moved in and
 * handed back but never trapped. While closed it is `hidden`, so it takes no layout space
 * and its controls leave the tab order.
 */
export class SettingsDrawer {
  private readonly app = byId('app');
  private readonly drawer = byId('settings-drawer');
  private readonly toggle = byId<HTMLButtonElement>('btn-settings');
  private readonly closeButton = byId<HTMLButtonElement>('btn-close-settings');

  constructor() {
    this.toggle.addEventListener('click', () => this.setOpen(!this.isOpen));
    this.closeButton.addEventListener('click', () => this.setOpen(false));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.isOpen) this.setOpen(false);
    });
  }

  get isOpen(): boolean {
    return !this.drawer.hidden;
  }

  private setOpen(open: boolean): void {
    this.drawer.hidden = !open;
    this.app.classList.toggle(OPEN_CLASS, open);
    this.toggle.setAttribute('aria-expanded', String(open));
    (open ? this.closeButton : this.toggle).focus();
  }
}
