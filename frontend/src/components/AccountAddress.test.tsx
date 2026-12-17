import { render, screen, fireEvent } from '@testing-library/react';
import { AccountAddress, formatWalletAddress } from './AccountAddress';

describe('AccountAddress RTL isolation (#981)', () => {
  const sampleAddress = 'GDQP2KPQGKIHYJGXNUIYOMHARUARCA7DJT5FO2FFOOKY3B2WSQHG4W37';

  it('isolates full and abbreviated addresses with dir="ltr"', () => {
    const { container } = render(
      <div dir="rtl">
        <AccountAddress address={sampleAddress} />
      </div>
    );
    const bdi = container.querySelector('bdi');
    expect(bdi).not.toBeNull();
    expect(bdi?.getAttribute('dir')).toBe('ltr');
    expect(bdi?.textContent).toBe(sampleAddress);
    expect(formatWalletAddress(sampleAddress, true)).toBe('GDQP2K…HG4W37');
  });

  it('copies only the underlying raw identifier', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<AccountAddress address={sampleAddress} abbreviate />);
    fireEvent.click(screen.getByRole('button', { name: /copy address/i }));
    expect(writeText).toHaveBeenCalledWith(sampleAddress);
  });
});
