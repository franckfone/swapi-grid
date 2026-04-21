import { Directive, ElementRef, Input, Output, EventEmitter, OnInit, OnDestroy, Renderer2 } from '@angular/core';

@Directive({
  selector: '[appColumnResize]',
  standalone: true,
})
export class ColumnResizeDirective implements OnInit, OnDestroy {
  @Input() appColumnResize: any;
  @Input() columnIndex = 0;
  @Input() minWidth = 60;
  @Output() resized = new EventEmitter<{ index: number; width: number }>();

  private handle!: HTMLElement;
  private startX = 0;
  private startWidth = 0;
  private resizing = false;
  private mouseMoveHandler = this.onMouseMove.bind(this);
  private mouseUpHandler = this.onMouseUp.bind(this);

  constructor(private el: ElementRef<HTMLElement>, private renderer: Renderer2) {}

  ngOnInit(): void {
    // Create resize handle
    this.handle = this.renderer.createElement('div');
    this.renderer.addClass(this.handle, 'resize-handle');
    this.renderer.appendChild(this.el.nativeElement, this.handle);
    this.renderer.setStyle(this.el.nativeElement, 'position', 'relative');

    this.handle.addEventListener('mousedown', this.onMouseDown.bind(this));
    this.handle.addEventListener('touchstart', this.onTouchStart.bind(this), { passive: false });
  }

  ngOnDestroy(): void {
    document.removeEventListener('mousemove', this.mouseMoveHandler);
    document.removeEventListener('mouseup', this.mouseUpHandler);
  }

  private onMouseDown(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.startResize(event.pageX);
    document.addEventListener('mousemove', this.mouseMoveHandler);
    document.addEventListener('mouseup', this.mouseUpHandler);
  }

  private onTouchStart(event: TouchEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const touch = event.touches[0];
    this.startResize(touch.pageX);
    const touchMove = (e: TouchEvent) => this.onMouseMove(e.touches[0] as any);
    const touchEnd = () => {
      this.onMouseUp();
      document.removeEventListener('touchmove', touchMove);
      document.removeEventListener('touchend', touchEnd);
    };
    document.addEventListener('touchmove', touchMove);
    document.addEventListener('touchend', touchEnd);
  }

  private startResize(pageX: number): void {
    this.resizing = true;
    this.startX = pageX;
    this.startWidth = this.el.nativeElement.offsetWidth;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }

  private onMouseMove(event: MouseEvent | Touch): void {
    if (!this.resizing) return;
    const diff = (event as any).pageX - this.startX;
    const newWidth = Math.max(this.minWidth, this.startWidth + diff);
    this.resized.emit({ index: this.columnIndex, width: newWidth });
  }

  private onMouseUp(): void {
    this.resizing = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    document.removeEventListener('mousemove', this.mouseMoveHandler);
    document.removeEventListener('mouseup', this.mouseUpHandler);
  }
}
