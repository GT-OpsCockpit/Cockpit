import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SearchCombobox, type ComboboxOption } from './search-combobox'

afterEach(cleanup)

const OPTIONS: ComboboxOption[] = [
  { value: 'fr', label: 'France (FR)' },
  { value: 'gb', label: 'United Kingdom (GB)' },
]

// Regression coverage for the accessibility fix (Bookings handoff session 10):
// Country/Customer/Driver/Partner used to render with no accessible name at
// all (their trigger button never received the id a <FormLabel>'s htmlFor
// pointed at). This renders the same <label for> + id pairing production
// code produces via <FormLabel>/<FormControl>, so a regression here would
// mean getByLabel can no longer find the trigger.
function LabelledCombobox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div>
      <label htmlFor="country-field">Country</label>
      <SearchCombobox
        id="country-field"
        value={value}
        onChange={onChange}
        options={OPTIONS}
        placeholder="Country…"
        searchPlaceholder="Search country…"
      />
    </div>
  )
}

describe('SearchCombobox', () => {
  it('is reachable via its associated label, and shows the placeholder when nothing is selected', () => {
    render(<LabelledCombobox value="" onChange={vi.fn()} />)
    expect(screen.getByLabelText('Country')).toHaveTextContent('Country…')
  })

  it('shows the selected option label instead of the placeholder once a value is set', () => {
    render(<LabelledCombobox value="fr" onChange={vi.fn()} />)
    expect(screen.getByLabelText('Country')).toHaveTextContent('France (FR)')
  })

  it('opens, filters, and reports the chosen option through onChange', () => {
    const onChange = vi.fn()
    render(<LabelledCombobox value="" onChange={onChange} />)

    fireEvent.click(screen.getByLabelText('Country'))
    fireEvent.change(screen.getByPlaceholderText('Search country…'), { target: { value: 'United' } })

    const option = screen.getByRole('option', { name: 'United Kingdom (GB)' })
    fireEvent.click(option)

    expect(onChange).toHaveBeenCalledWith('gb')
  })

  // Regression coverage for the bug reported on /events and /invoicing: the
  // remote-search pickers used to append every option ever seen to the live
  // results (the old useOptionMemory), so typing a query left the previous
  // 20 rows sitting in the list — the dropdown looked like it had ignored
  // the search entirely. Only the labels are remembered now, and only to
  // keep the trigger readable.
  it('shows only the options it is given, in remote-search mode', () => {
    const { rerender } = render(
      <SearchCombobox value="" onChange={vi.fn()} options={OPTIONS} onSearchChange={vi.fn()} searchValue="" />,
    )
    fireEvent.click(screen.getByRole('combobox'))
    expect(screen.getAllByRole('option')).toHaveLength(2)

    rerender(
      <SearchCombobox
        value=""
        onChange={vi.fn()}
        options={[{ value: 'gb', label: 'United Kingdom (GB)' }]}
        onSearchChange={vi.fn()}
        searchValue="United"
      />,
    )
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['United Kingdom (GB)'])
  })

  it('keeps showing the selected label after that option drops out of the results', async () => {
    const { rerender } = render(
      <SearchCombobox value="fr" onChange={vi.fn()} options={OPTIONS} onSearchChange={vi.fn()} searchValue="" />,
    )
    // The label memory fills from an effect, so let it flush before the option disappears.
    await screen.findByRole('combobox')

    rerender(
      <SearchCombobox
        value="fr"
        onChange={vi.fn()}
        options={[{ value: 'gb', label: 'United Kingdom (GB)' }]}
        onSearchChange={vi.fn()}
        searchValue="United"
      />,
    )
    expect(screen.getByRole('combobox')).toHaveTextContent('France (FR)')
  })

  it('falls back to selectedLabel for a value no search has returned yet', () => {
    render(
      <SearchCombobox
        value="fr"
        onChange={vi.fn()}
        options={[]}
        selectedLabel="France (FR)"
        onSearchChange={vi.fn()}
        searchValue=""
      />,
    )
    expect(screen.getByRole('combobox')).toHaveTextContent('France (FR)')
  })

  it('shows the placeholder, not the seed label, once the value is cleared', () => {
    render(
      <SearchCombobox
        value=""
        onChange={vi.fn()}
        options={[]}
        placeholder="Driver…"
        selectedLabel="Julien Sebrier (D-FR-INT-001)"
        onSearchChange={vi.fn()}
        searchValue=""
      />,
    )
    expect(screen.getByRole('combobox')).toHaveTextContent('Driver…')
    expect(screen.getByRole('combobox')).not.toHaveTextContent('Julien Sebrier')
  })

  it('announces an in-flight search instead of claiming there are no results', () => {
    render(
      <SearchCombobox
        value=""
        onChange={vi.fn()}
        options={[]}
        loading
        onSearchChange={vi.fn()}
        searchValue="Fra"
        emptyText="No results."
      />,
    )
    fireEvent.click(screen.getByRole('combobox'))
    expect(screen.getByText('Searching…')).toBeInTheDocument()
    expect(screen.queryByText('No results.')).not.toBeInTheDocument()
  })
  // The Area field suggests a country's major cities but must still accept a
  // city that isn't catalogued — the legacy's field was free-form
  // (initAreaCombo, common.js:832) and constraining it into a closed list
  // would be a regression, not a fix.
  describe('allowCustomValue', () => {
    it('lets the user commit text that matches no option', () => {
      const onChange = vi.fn()
      render(<SearchCombobox value="" onChange={onChange} options={OPTIONS} allowCustomValue />)

      fireEvent.click(screen.getByRole('combobox'))
      fireEvent.change(screen.getByPlaceholderText('Search…'), { target: { value: 'Saint-Tropez' } })
      fireEvent.click(screen.getByText('Use \u201cSaint-Tropez\u201d'))

      expect(onChange).toHaveBeenCalledWith('Saint-Tropez')
    })

    it('shows the committed free-text value on the trigger, though no option carries it', () => {
      render(<SearchCombobox value="Saint-Tropez" onChange={vi.fn()} options={OPTIONS} allowCustomValue />)
      expect(screen.getByRole('combobox')).toHaveTextContent('Saint-Tropez')
    })

    it('does not offer to re-create a value that is already an option', () => {
      render(<SearchCombobox value="" onChange={vi.fn()} options={OPTIONS} allowCustomValue />)

      fireEvent.click(screen.getByRole('combobox'))
      fireEvent.change(screen.getByPlaceholderText('Search…'), { target: { value: 'France (FR)' } })

      expect(screen.queryByText('Use \u201cFrance (FR)\u201d')).not.toBeInTheDocument()
    })

    it('never claims there are no results while the free-text row is on screen', () => {
      render(
        <SearchCombobox value="" onChange={vi.fn()} options={OPTIONS} allowCustomValue emptyText="No results." />,
      )

      fireEvent.click(screen.getByRole('combobox'))
      fireEvent.change(screen.getByPlaceholderText('Search…'), { target: { value: 'Zzz' } })

      expect(screen.queryByText('No results.')).not.toBeInTheDocument()
    })

    // While the options are still loading, the typed text may well turn out
    // to be one of them: offering "Use …" then swaps that row for the option
    // under the pointer as soon as they land (issue #6).
    it('offers no free-text row until the options have loaded', () => {
      const { rerender } = render(
        <SearchCombobox value="" onChange={vi.fn()} options={[]} allowCustomValue loading />,
      )

      fireEvent.click(screen.getByRole('combobox'))
      fireEvent.change(screen.getByPlaceholderText('Search…'), { target: { value: 'France (FR)' } })
      expect(screen.queryByText('Use \u201cFrance (FR)\u201d')).not.toBeInTheDocument()

      rerender(<SearchCombobox value="" onChange={vi.fn()} options={OPTIONS} allowCustomValue />)
      expect(screen.getByRole('option', { name: 'France (FR)' })).toBeInTheDocument()
      expect(screen.queryByText('Use \u201cFrance (FR)\u201d')).not.toBeInTheDocument()
    })

    it('forgets what was typed once the popover closes', () => {
      const onChange = vi.fn()
      render(<SearchCombobox value="" onChange={onChange} options={OPTIONS} allowCustomValue />)

      fireEvent.click(screen.getByRole('combobox'))
      fireEvent.change(screen.getByPlaceholderText('Search…'), { target: { value: 'Saint-Tropez' } })
      fireEvent.click(screen.getByText('Use \u201cSaint-Tropez\u201d'))

      fireEvent.click(screen.getByRole('combobox'))
      expect(screen.getByPlaceholderText('Search…')).toHaveValue('')
    })
  })

  // "Local" is shown in every country's Area list but is only a valid value
  // in France (common.js:832) — greyed out, not absent.
  it('shows a disabled option but refuses to select it', () => {
    const onChange = vi.fn()
    render(
      <SearchCombobox
        value=""
        onChange={onChange}
        options={[{ value: 'Local', label: 'Local', disabled: true }, ...OPTIONS]}
      />,
    )

    fireEvent.click(screen.getByRole('combobox'))
    const local = screen.getByRole('option', { name: 'Local' })
    expect(local).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(local)

    expect(onChange).not.toHaveBeenCalled()
  })

  // Picking an option closes the list and hands focus back to its trigger a
  // tick later. If the next field was opened in between (a quick user, or a
  // test), that late focus closed it again under the pointer (issue #6).
  it('leaves the next field open when its own list closes after it was opened', async () => {
    render(
      <div>
        <SearchCombobox aria-label="First" value="" onChange={vi.fn()} options={OPTIONS} searchPlaceholder="Search first…" />
        <SearchCombobox aria-label="Second" value="" onChange={vi.fn()} options={OPTIONS} searchPlaceholder="Search second…" />
      </div>,
    )

    fireEvent.click(screen.getByRole('combobox', { name: 'First' }))
    fireEvent.click(screen.getByRole('option', { name: 'France (FR)' }))
    fireEvent.click(screen.getByRole('combobox', { name: 'Second' }))
    screen.getByPlaceholderText('Search second…').focus()
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)))

    expect(screen.getByPlaceholderText('Search second…')).toBeInTheDocument()
  })

  it('still hands focus back to its trigger when nothing else took it', async () => {
    render(<SearchCombobox aria-label="Only" value="" onChange={vi.fn()} options={OPTIONS} />)

    fireEvent.click(screen.getByRole('combobox', { name: 'Only' }))
    fireEvent.click(screen.getByRole('option', { name: 'France (FR)' }))
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)))

    expect(screen.getByRole('combobox', { name: 'Only' })).toHaveFocus()
  })
})
