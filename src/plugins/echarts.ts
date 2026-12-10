/**
 * ECharts 按需引入（架构 §10：tree-shaking 控制体积）。
 *
 * 仅注册进度页用到的图表类型与组件，避免全量打包。
 * 供 ProgressView 通过 vue-echarts 的 VChart 使用。
 */
import { use } from 'echarts/core';
import { LineChart, BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

use([LineChart, BarChart, GridComponent, TooltipComponent, CanvasRenderer]);
