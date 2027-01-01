// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthLayout } from './auth-layout';

describe('AuthLayout cover', () => {
  afterEach(() => cleanup());
  it('renders decorative canvases for desktop and mobile bands', () => {
    const { container } = render(
      <AuthLayout>
        <p>Nội dung đăng nhập</p>
      </AuthLayout>,
    );

    const canvases = container.querySelectorAll('canvas');
    expect(canvases).toHaveLength(2);
    for (const canvas of canvases) {
      expect(canvas.getAttribute('aria-hidden')).toBe('true');
    }
    expect(screen.getByText('Nội dung đăng nhập')).toBeInTheDocument();
  });
});
