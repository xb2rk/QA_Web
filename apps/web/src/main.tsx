import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

function BootstrapScreen() {
  return (
    <main className="bootstrap">
      <p className="bootstrap__eyebrow">Nền tảng vận hành QA nội bộ</p>
      <h1 className="bootstrap__title">Aether</h1>
      <p className="bootstrap__body">
        Batch 1A đã dựng xong khung repo. Giao diện đăng nhập và AppShell sẽ được triển khai ở Phase
        1D.
      </p>
    </main>
  );
}

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Không tìm thấy phần tử #root.');
}

createRoot(rootElement).render(
  <StrictMode>
    <BootstrapScreen />
  </StrictMode>,
);
