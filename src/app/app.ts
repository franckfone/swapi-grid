import { Component } from '@angular/core';
import { DataGridComponent } from './components/data-grid/data-grid.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [DataGridComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {}
