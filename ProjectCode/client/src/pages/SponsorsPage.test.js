import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SponsorsPage from './SponsorsPage';
import { useAdmin, useAuth } from '../context';
import {
  getAllDonors,
  getPublicDonors,
  createDonor,
  updateDonor,
  deleteDonor,
  getHideAmounts,
  toggleHideAmounts
} from '../api/donors';

jest.mock('../context', () => ({
  useAdmin: jest.fn(),
  useAuth: jest.fn(),
}));
let mockAutoFillOptions = null;
jest.mock('../hooks', () => ({
  useAutoFillOnTab: (options) => {
    mockAutoFillOptions = options;
    return jest.fn();
  },
}));
jest.mock('../api/donors', () => ({
  getAllDonors: jest.fn(),
  getPublicDonors: jest.fn(),
  createDonor: jest.fn(),
  updateDonor: jest.fn(),
  deleteDonor: jest.fn(),
  getHideAmounts: jest.fn(),
  toggleHideAmounts: jest.fn(),
}));
// The ledger has its own test suite (DonationLedger.test.js); stub it here
jest.mock('../components/DonationLedger', () => ({
  __esModule: true,
  default: () => {
    const React = require('react');
    return React.createElement('div', { 'data-testid': 'donation-ledger' });
  },
}));
// The hero donation card has its own test suite (DonationHeroCard.test.js); stub it here
jest.mock('../components/DonationHeroCard', () => ({
  __esModule: true,
  default: ({ language }) => {
    const React = require('react');
    return React.createElement('div', { 'data-testid': 'donation-hero-card', 'data-language': language || 'bilingual' });
  },
}));

const publicDonors = [
  { donation_id: 1, donor_id: 'IND_1', name: 'Jane Zhang', donor_type: 'individual', donation_date: '2026-01-15', message: 'Go NewBee!', amount: null },
  { donation_id: 2, donor_id: 'IND_2', name: 'Should Not Show', donor_type: 'individual', hide_name: true, message: 'secret note', amount: null },
  { donation_id: 3, donor_id: 'ENT_1', name: 'Acme Corp', donor_type: 'enterprise', amount: null, donation_date: '2026-02-01' },
];

const adminDonors = {
  individual_donors: [
    { donation_id: 1, donor_id: 'IND_1', name: 'Jane Zhang', donor_type: 'individual', amount: '250', donation_date: '2026-01-15', message: 'Go NewBee!', notes: 'via zelle' },
    { donation_id: 2, donor_id: 'IND_2', name: 'Hidden Henry', donor_type: 'individual', amount: '80', hide_name: true },
  ],
  enterprise_donors: [
    { donation_id: 3, donor_id: 'ENT_1', name: 'Acme Corp', donor_type: 'enterprise', amount: '1500.5', donation_date: '2026-02-01' },
  ],
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <SponsorsPage />
    </MemoryRouter>
  );

const renderEnglishPage = () =>
  render(
    <MemoryRouter initialEntries={['/en/sponsors']}>
      <SponsorsPage language="en" />
    </MemoryRouter>
  );

beforeEach(() => {
  jest.clearAllMocks();
  useAdmin.mockReturnValue({ adminModeEnabled: false });
  useAuth.mockReturnValue({ currentUser: { uid: 'admin-uid' } });
  getPublicDonors.mockResolvedValue(publicDonors);
  getAllDonors.mockResolvedValue(adminDonors);
  getHideAmounts.mockResolvedValue({ hide_amounts: false });
  toggleHideAmounts.mockResolvedValue({ hide_amounts: true });
  createDonor.mockResolvedValue({});
  updateDonor.mockResolvedValue({});
  deleteDonor.mockResolvedValue({});
});

describe('public view', () => {
  test('renders individual donor cards with privacy rules applied', async () => {
    renderPage();
    expect(await screen.findByText('Jane Zhang')).toBeInTheDocument();
    // Anonymous donor's name replaced and their message hidden
    expect(screen.getByText('Anonymous Donor / 匿名捐赠者')).toBeInTheDocument();
    expect(screen.queryByText('Should Not Show')).not.toBeInTheDocument();
    expect(screen.queryByText(/secret note/)).not.toBeInTheDocument();
    // Public message shown for named donor
    expect(screen.getByText('"Go NewBee!"')).toBeInTheDocument();
    // No amounts in public mode
    expect(screen.queryByText(/^\$/)).not.toBeInTheDocument();
    // Thank-you line for individual donors without amount
    expect(screen.getAllByText(/Thank you for your support!/).length).toBeGreaterThan(0);
    // Date chip formatted (new Date('YYYY-MM-DD') is UTC midnight, so the
    // rendered day depends on the local timezone — accept either side)
    expect(screen.getByText(/Jan 1[45], 2026/)).toBeInTheDocument();
    // Hero donation card at the top of the page
    expect(screen.getByTestId('donation-hero-card')).toBeInTheDocument();
  });

  test('tabs switch between individual and enterprise donors', async () => {
    renderPage();
    const jane = await screen.findByText('Jane Zhang');
    const acme = screen.getByText('Acme Corp');
    expect(jane).toBeVisible();
    expect(acme).not.toBeVisible();

    fireEvent.click(screen.getByRole('tab', { name: /Enterprise Donors/ }));
    expect(screen.getByText('Acme Corp')).toBeVisible();
    expect(screen.getByText('Jane Zhang')).not.toBeVisible();
  });

  test('shows empty state when there are no donors', async () => {
    getPublicDonors.mockResolvedValue([]);
    renderPage();
    expect((await screen.findAllByText(/No donors yet\./)).length).toBe(2);
  });

  test('shows dismissible error alert when donor fetch fails', async () => {
    getPublicDonors.mockRejectedValue(new Error('down'));
    renderPage();
    const alert = await screen.findByText(/Failed to load donors/);
    expect(alert).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Close'));
    await waitFor(() =>
      expect(screen.queryByText(/Failed to load donors/)).not.toBeInTheDocument()
    );
  });

  test('public users see no admin affordances', async () => {
    renderPage();
    await screen.findByText('Jane Zhang');
    expect(screen.queryByText(/Add Donor/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Amounts Visible|Amounts Hidden/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('EditIcon')).not.toBeInTheDocument();
    expect(screen.queryByTestId('DeleteIcon')).not.toBeInTheDocument();
    expect(getHideAmounts).not.toHaveBeenCalled();
  });
});

describe('admin view', () => {
  beforeEach(() => {
    useAdmin.mockReturnValue({ adminModeEnabled: true });
  });

  test('shows full donor data with formatted amounts, admin alert and edit/delete buttons', async () => {
    renderPage();
    expect(await screen.findByText('Jane Zhang')).toBeInTheDocument();
    expect(getAllDonors).toHaveBeenCalled();
    expect(getPublicDonors).not.toHaveBeenCalled();
    expect(screen.getByText(/Admin mode enabled/)).toBeInTheDocument();
    expect(screen.getByText('$250.00')).toBeInTheDocument();
    expect(screen.getByText('$1,500.50')).toBeInTheDocument();
    // 3 donors, each with edit + delete
    expect(screen.getAllByTestId('EditIcon')).toHaveLength(3);
    expect(screen.getAllByTestId('DeleteIcon')).toHaveLength(3);
  });

  test('hide-amounts toggle reflects setting and calls the api', async () => {
    renderPage();
    expect(await screen.findByText('Amounts Visible / 金额可见')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Amounts Visible / 金额可见'));
    expect(await screen.findByText('Amounts Hidden / 金额已隐藏')).toBeInTheDocument();
    expect(toggleHideAmounts).toHaveBeenCalled();
  });

  test('hide-amounts toggle failure shows an error alert', async () => {
    toggleHideAmounts.mockRejectedValue(new Error('nope'));
    renderPage();
    fireEvent.click(await screen.findByText('Amounts Visible / 金额可见'));
    expect(await screen.findByText(/Failed to toggle amount visibility/)).toBeInTheDocument();
  });

  test('add-donor dialog saves a new individual donor and refreshes the list', async () => {
    renderPage();
    await screen.findByText('Jane Zhang');
    fireEvent.click(screen.getByText('Add Donor / 添加捐赠者'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Add Donor / 添加捐赠者')).toBeInTheDocument();

    const saveButton = within(dialog).getByText('Save / 保存').closest('button');
    expect(saveButton).toBeDisabled(); // name + amount required

    fireEvent.change(within(dialog).getByLabelText(/Name \/ 名称/), { target: { value: 'New Donor' } });
    expect(saveButton).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(/Amount/), { target: { value: '300' } });
    fireEvent.change(within(dialog).getByLabelText(/Message/), { target: { value: 'Keep running!' } });
    fireEvent.change(within(dialog).getByLabelText(/Donation Date/), { target: { value: '2026-07-01' } });
    // Anonymous + hide-message switches
    fireEvent.click(within(dialog).getByLabelText(/Anonymous Donor/));
    fireEvent.click(within(dialog).getByLabelText(/Hide message/));
    expect(saveButton).not.toBeDisabled();

    fireEvent.click(saveButton);
    await waitFor(() =>
      expect(createDonor).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'New Donor',
          donor_type: 'individual',
          amount: 300,
          donation_date: '2026-07-01',
          donation_event: 'General Support',
          message: 'Keep running!',
          hide_name: true,
          hide_message: true,
          quantity: 1,
        }),
        'admin-uid'
      )
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // Initial fetch + refresh after save
    await waitFor(() => expect(getAllDonors).toHaveBeenCalledTimes(2));
  });

  test('adding from the enterprise tab creates an enterprise donor', async () => {
    renderPage();
    await screen.findByText('Jane Zhang');
    fireEvent.click(screen.getByRole('tab', { name: /Enterprise Donors/ }));
    fireEvent.click(screen.getByText('Add Donor / 添加捐赠者'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Name \/ 名称/), { target: { value: 'Big Co' } });
    fireEvent.change(within(dialog).getByLabelText(/Amount/), { target: { value: '1000' } });
    fireEvent.click(within(dialog).getByText('Save / 保存'));
    await waitFor(() =>
      expect(createDonor).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Big Co', donor_type: 'enterprise', amount: 1000 }),
        'admin-uid'
      )
    );
  });

  test('auto-fill hook is wired to the donor form fields', async () => {
    renderPage();
    await screen.findByText('Jane Zhang');
    fireEvent.click(screen.getByText('Add Donor / 添加捐赠者'));
    const dialog = await screen.findByRole('dialog');
    act(() => mockAutoFillOptions.setValue('name', 'Anonymous Donor'));
    expect(within(dialog).getByLabelText(/Name \/ 名称/)).toHaveValue('Anonymous Donor');
  });

  test('cancel closes the dialog without saving', async () => {
    renderPage();
    await screen.findByText('Jane Zhang');
    fireEvent.click(screen.getByText('Add Donor / 添加捐赠者'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByText('Cancel / 取消'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(createDonor).not.toHaveBeenCalled();
  });

  test('edit dialog pre-fills donor data and updates via updateDonor', async () => {
    renderPage();
    await screen.findByText('Jane Zhang');
    fireEvent.click(screen.getAllByTestId('EditIcon')[0].closest('button'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Edit Donor / 编辑捐赠者')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Name \/ 名称/)).toHaveValue('Jane Zhang');
    expect(within(dialog).getByLabelText(/Notes/)).toHaveValue('via zelle');

    fireEvent.change(within(dialog).getByLabelText(/Amount/), { target: { value: '275' } });
    fireEvent.change(within(dialog).getByLabelText(/Notes/), { target: { value: 'via check' } });
    fireEvent.click(within(dialog).getByText('Save / 保存'));
    await waitFor(() =>
      expect(updateDonor).toHaveBeenCalledWith(
        'IND_1',
        expect.objectContaining({ name: 'Jane Zhang', amount: 275, notes: 'via check', hide_name: false }),
        'admin-uid'
      )
    );
  });

  test('hidden message shows struck through in admin mode', async () => {
    getAllDonors.mockResolvedValue({
      individual_donors: [
        { donation_id: 9, donor_id: 'IND_9', name: 'Boiler Plate', donor_type: 'individual', amount: '10', message: 'ugly Zelle boilerplate', hide_message: true },
      ],
      enterprise_donors: [],
    });
    renderPage();
    const msg = await screen.findByText('"ugly Zelle boilerplate"');
    expect(msg).toHaveStyle('text-decoration: line-through');
  });

  test('save failure shows an error alert and keeps saving state consistent', async () => {
    createDonor.mockRejectedValue(new Error('boom'));
    renderPage();
    await screen.findByText('Jane Zhang');
    fireEvent.click(screen.getByText('Add Donor / 添加捐赠者'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Name \/ 名称/), { target: { value: 'X' } });
    fireEvent.change(within(dialog).getByLabelText(/Amount/), { target: { value: '5' } });
    fireEvent.click(within(dialog).getByText('Save / 保存'));
    expect(await screen.findByText(/Failed to save donor/)).toBeInTheDocument();
  });

  test('delete flow confirms and calls deleteDonor', async () => {
    renderPage();
    await screen.findByText('Jane Zhang');
    fireEvent.click(screen.getAllByTestId('DeleteIcon')[0].closest('button'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Are you sure you want to delete donor "Jane Zhang"\?/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByText('Delete / 删除'));
    await waitFor(() => expect(deleteDonor).toHaveBeenCalledWith('IND_1', 'admin-uid'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(getAllDonors).toHaveBeenCalledTimes(2));
  });

  test('delete cancel closes the dialog without deleting', async () => {
    renderPage();
    await screen.findByText('Jane Zhang');
    fireEvent.click(screen.getAllByTestId('DeleteIcon')[0].closest('button'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByText('Cancel / 取消'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleteDonor).not.toHaveBeenCalled();
  });

  test('delete dialog closes on Escape', async () => {
    renderPage();
    await screen.findByText('Jane Zhang');
    fireEvent.click(screen.getAllByTestId('DeleteIcon')[0].closest('button'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleteDonor).not.toHaveBeenCalled();
  });

  test('delete failure shows an error alert', async () => {
    deleteDonor.mockRejectedValue(new Error('nope'));
    renderPage();
    await screen.findByText('Jane Zhang');
    fireEvent.click(screen.getAllByTestId('DeleteIcon')[0].closest('button'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByText('Delete / 删除'));
    expect(await screen.findByText(/Failed to delete donor/)).toBeInTheDocument();
  });

  test('hide-amounts fetch failure is tolerated', async () => {
    getHideAmounts.mockRejectedValue(new Error('down'));
    renderPage();
    expect(await screen.findByText('Jane Zhang')).toBeInTheDocument();
    expect(screen.getByText('Amounts Visible / 金额可见')).toBeInTheDocument();
  });

  test('shows the admin-only ledger tab and renders the ledger', async () => {
    renderPage();
    await screen.findByText('Jane Zhang');
    const ledgerTab = screen.getByText('All Donations · Ledger');
    expect(ledgerTab).toBeInTheDocument();
    expect(screen.getByText('ADMIN')).toBeInTheDocument();

    fireEvent.click(ledgerTab);
    expect(screen.getByTestId('donation-ledger')).toBeVisible();
  });
});

describe('ledger tab visibility', () => {
  test('ledger tab is hidden in public mode', async () => {
    useAdmin.mockReturnValue({ adminModeEnabled: false });
    renderPage();
    await screen.findByText('Jane Zhang');
    expect(screen.queryByText('All Donations · Ledger')).not.toBeInTheDocument();
    expect(screen.queryByTestId('donation-ledger')).not.toBeInTheDocument();
  });
});

describe('English public page (/en/sponsors)', () => {
  test('shows the open-to-all section before donations, with calendar and join links', async () => {
    const { container } = renderEnglishPage();
    await screen.findByText('Jane Zhang');

    const section = container.querySelector('#open-to-all');
    expect(section).not.toBeNull();
    expect(within(section).getByRole('heading', { name: 'Open to everyone' })).toBeInTheDocument();
    expect(within(section).getByText(/founded in 2016 by Chinese runners in New York and is open to everyone/)).toBeInTheDocument();
    expect(within(section).getByText(/public group runs welcome runners of all backgrounds, languages, and experience levels/)).toBeInTheDocument();
    expect(within(section).getByText(/You do not need to be a club member to join a public group run/)).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'View calendar' })).toHaveAttribute('href', '/calendar');
    expect(within(section).getByRole('link', { name: 'Join NewBee' })).toHaveAttribute('href', '/join');
    // Section comes before the donation card in document order
    const card = screen.getByTestId('donation-hero-card');
    expect(card).toHaveAttribute('data-language', 'en');
    expect(section.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('link', { name: '中文 / Bilingual' })).toHaveAttribute('href', '/sponsors');
  });

  test('is English-only UI with no legal specifics (donor data aside)', async () => {
    const { container } = renderEnglishPage();
    await screen.findByText('Jane Zhang');
    expect(screen.getByText('Anonymous Donor')).toBeInTheDocument();
    expect(screen.getAllByText('Thank you for your support!').length).toBeGreaterThan(0);
    expect(screen.getByRole('tab', { name: 'Individual Donors' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Enterprise Donors' })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/EIN|501\(c\)\(3\)|tax-deductible|member-only/i);
    // The only Chinese on the page is the link back to the bilingual page
    expect(container.textContent.replace('中文 / Bilingual', '')).not.toMatch(/[\u3400-\u9fff]/);
  });

  test('stays public and read-only even when admin mode is on', async () => {
    useAdmin.mockReturnValue({ adminModeEnabled: true });
    renderEnglishPage();
    expect(await screen.findByText('Jane Zhang')).toBeInTheDocument();
    expect(getPublicDonors).toHaveBeenCalled();
    expect(getAllDonors).not.toHaveBeenCalled();
    expect(getHideAmounts).not.toHaveBeenCalled();
    expect(screen.queryByText(/Admin mode enabled/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Add Donor/)).not.toBeInTheDocument();
    expect(screen.queryByText(/All Donations/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('donation-ledger')).not.toBeInTheDocument();
    expect(screen.queryByTestId('EditIcon')).not.toBeInTheDocument();
    expect(screen.queryByTestId('DeleteIcon')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText(/^\$/)).not.toBeInTheDocument();
  });

  test('load failure shows an English-only error', async () => {
    getPublicDonors.mockRejectedValue(new Error('down'));
    renderEnglishPage();
    expect(await screen.findByText('Failed to load donors. Please try again.')).toBeInTheDocument();
  });

  test('the bilingual page links to the English page and keeps its Chinese labels', async () => {
    renderPage();
    await screen.findByText('Jane Zhang');
    expect(screen.getByRole('link', { name: 'English' })).toHaveAttribute('href', '/en/sponsors');
    expect(screen.getByText('我们的捐赠者')).toBeInTheDocument();
    expect(screen.getByTestId('donation-hero-card')).toHaveAttribute('data-language', 'bilingual');
    expect(screen.queryByText('Open to everyone')).not.toBeInTheDocument();
  });
});
