import { useState } from 'react'

function validate(values) {
  const errors = {}
  const name = values.name.trim()
  if (name.length < 2) errors.name = 'Service name must be at least 2 characters.'
  else if (name.length > 60) errors.name = 'Service name must be 60 characters or fewer.'
  if (!values.url.trim()) {
    errors.url = 'Enter a service URL.'
  } else {
    try {
      const parsed = new URL(values.url.trim())
      if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) {
        errors.url = 'Use a valid HTTP or HTTPS URL.'
      }
    } catch {
      errors.url = 'Enter a valid HTTP or HTTPS URL.'
    }
  }
  if (values.description.trim().length > 250) errors.description = 'Description must be 250 characters or fewer.'
  return errors
}

function ServiceForm({ onSubmit, onCancel }) {
  const [values, setValues] = useState({ name: '', url: '', description: '' })
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const updateField = (event) => {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setFieldErrors((current) => ({ ...current, [name]: '' }))
    setSubmitError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const errors = validate(values)
    setFieldErrors(errors)
    setSubmitError('')
    if (Object.keys(errors).length) return

    setIsSaving(true)
    try {
      await onSubmit({
        name: values.name.trim(),
        url: values.url.trim(),
        description: values.description.trim(),
      })
      setValues({ name: '', url: '', description: '' })
      onCancel()
    } catch (error) {
      const details = error.details?.map((detail) => detail.message).filter(Boolean) || []
      setSubmitError(details.length ? error.message + ': ' + details.join(' ') : error.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="form-panel" aria-labelledby="add-service-title">
      <div className="form-panel-heading">
        <div>
          <span className="eyebrow">NEW REGISTRATION</span>
          <h2 id="add-service-title">Add a service</h2>
          <p>Register a service to include it in your workspace.</p>
        </div>
        <button className="icon-button close-form" type="button" onClick={onCancel} aria-label="Close add service form">×</button>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-fields">
          <label className="form-field">
            <span>Service name <span className="required-mark">*</span></span>
            <input name="name" value={values.name} onChange={updateField} placeholder="e.g. Customer API" minLength={2} maxLength={60} aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? 'service-name-error' : undefined} />
            {fieldErrors.name && <span className="field-error" id="service-name-error">{fieldErrors.name}</span>}
          </label>
          <label className="form-field">
            <span>Service URL <span className="required-mark">*</span></span>
            <input name="url" type="url" value={values.url} onChange={updateField} placeholder="https://api.example.com" aria-invalid={Boolean(fieldErrors.url)} aria-describedby={fieldErrors.url ? 'service-url-error' : undefined} />
            {fieldErrors.url && <span className="field-error" id="service-url-error">{fieldErrors.url}</span>}
          </label>
          <label className="form-field form-field-wide">
            <span>Description <span className="optional-label">Optional</span></span>
            <textarea name="description" value={values.description} onChange={updateField} placeholder="What does this service do?" rows="3" maxLength={250} aria-invalid={Boolean(fieldErrors.description)} aria-describedby={fieldErrors.description ? 'service-description-error' : undefined} />
            {fieldErrors.description && <span className="field-error" id="service-description-error">{fieldErrors.description}</span>}
          </label>
        </div>

        {submitError && <div className="form-error" role="alert">{submitError}</div>}
        <div className="form-actions">
          <span className="form-note"><span className="required-mark">*</span> Required fields</span>
          <div className="action-group">
            <button className="button button-secondary" type="button" onClick={onCancel} disabled={isSaving}>Cancel</button>
            <button className="button button-primary" type="submit" disabled={isSaving}>
              {isSaving ? <><span className="button-spinner" />Adding…</> : 'Add service'}
            </button>
          </div>
        </div>
      </form>
    </section>
  )
}

export default ServiceForm
