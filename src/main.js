import '@fontsource-variable/onest';
import './styles/main.css';
import { loadCad } from './model/shapes.js';

// сначала форма корпуса, потом всё остальное: модель собирается сразу при запуске приложения
try {
  await loadCad(`${import.meta.env.BASE_URL}model/valve-cad.json`);
  await import('./app/index.js');
} catch (error) {
  console.error(error);
  const loading = document.getElementById('loading');
  if (loading)
    loading.textContent = 'Не получилось показать 3D-модель. Обновите страницу или откройте её в свежей версии Chrome, Safari или Firefox.';
}
