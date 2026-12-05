import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LocalizedField } from '@/components/admin/LocalizedField'

describe('LocalizedField', () => {
  it('muestra los campos es/en con sus valores y sin botón de traducir', () => {
    render(<LocalizedField name="title" label="Título" es="Hola" en="Hello" />)
    expect(screen.getByLabelText('Título (es)')).toHaveValue('Hola')
    expect(screen.getByLabelText('Título (en)')).toHaveValue('Hello')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('envía ambos campos con sus nombres', async () => {
    render(
      <form data-testid="f">
        <LocalizedField name="title" label="Título" es="Hola" />
      </form>,
    )
    await userEvent.type(screen.getByLabelText('Título (en)'), 'Hi')
    const fd = new FormData(screen.getByTestId('f') as HTMLFormElement)
    expect(fd.get('title_es')).toBe('Hola')
    expect(fd.get('title_en')).toBe('Hi')
  })
})
