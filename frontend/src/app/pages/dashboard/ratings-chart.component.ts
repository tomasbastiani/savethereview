import { AfterViewInit, Component, ElementRef, OnDestroy, effect, input, viewChild } from '@angular/core';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Dashboard } from '../../core/models';

Chart.register(BarController, BarElement, LineController, LineElement, PointElement, CategoryScale, LinearScale, Tooltip, Legend);

/** Ratings per day: stacked bars (good / low) plus the daily average line. */
@Component({
  selector: 'app-ratings-chart',
  standalone: true,
  template: `<div class="chart"><canvas #canvas aria-label="Calificaciones por día" role="img"></canvas></div>`,
  styles: `.chart { position: relative; height: 280px; }`,
})
export class RatingsChartComponent implements AfterViewInit, OnDestroy {
  data = input.required<Dashboard['ratings_by_day']>();
  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart?: Chart;

  constructor() {
    effect(() => {
      const days = this.data();
      if (this.chart) this.update(days);
    });
  }

  ngAfterViewInit(): void {
    this.chart = new Chart(this.canvas().nativeElement, {
      type: 'bar',
      data: { labels: [], datasets: [] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 10 } },
          y: { stacked: true, beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: 'Calificaciones' } },
          avg: { position: 'right', min: 1, max: 5, grid: { display: false }, title: { display: true, text: 'Promedio' } },
        },
        plugins: { legend: { position: 'bottom' } },
      },
    });
    this.update(this.data());
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }

  private update(days: Dashboard['ratings_by_day']): void {
    if (!this.chart) return;
    this.chart.data.labels = days.map((d) => {
      const [, m, day] = d.date.split('-');
      return `${day}/${m}`;
    });
    this.chart.data.datasets = [
      {
        type: 'bar',
        label: 'Buenas',
        data: days.map((d) => d.count - d.low),
        backgroundColor: '#7986cb',
        stack: 'ratings',
      },
      {
        type: 'bar',
        label: 'Bajas',
        data: days.map((d) => d.low),
        backgroundColor: '#e57373',
        stack: 'ratings',
      },
      {
        type: 'line',
        label: 'Promedio',
        data: days.map((d) => d.average),
        borderColor: '#ffa000',
        backgroundColor: '#ffa000',
        yAxisID: 'avg',
        spanGaps: true,
        tension: 0.3,
        pointRadius: 2,
      },
    ];
    this.chart.update();
  }
}
