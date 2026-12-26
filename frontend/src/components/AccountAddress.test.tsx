import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AccountAddress, formatWalletAddress } from './AccountAddress';

describe('AccountAddress RTL abbreviation', () => {
  const address = 'GDQP2KPQGKIHYJGXNUIYOMHARUARCA7DJT5FO2FFOOKY3B2WSQHG4W37';

  it('abbreviates only the display and keeps the isolated raw address attribute', () => {
    const { container } = render(
      <div dir="rtl"><AccountAddress address={address} abbreviate /></div>,
    );
    const bdi = container.querySelector('bdi');
    expect(bdi).toHaveAttribute('dir', 'ltr');
    expect(bdi).toHaveAttribute('data-address', address);
    expect(formatWalletAddress(address, true)).toBe('GDQP2K…HG4W37');
    expect(formatWalletAddress(address)).toBe(address);
  });

  it('copies the full underlying identifier', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<AccountAddress address={address} abbreviate />);
    fireEvent.click(screen.getByRole('button', { name: /copy address/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(address));
  });
});
