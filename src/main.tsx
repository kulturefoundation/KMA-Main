import "./index.css"
import { initReactApp } from "../app/javascript/react_app.jsx"

declare global {
  interface Window {
    ENV: {
      APP_NAME: string
      DISPLAY_HERO: string
      TENANT_ID: number
      TENANT_CENTRAL: boolean
      TENANT_TEMPLATE: string
      TENANT_THEME?: Record<string, string>
    }
    AlbumsHelper?: {
      default_image_sqr: string
      default_image: string
    }
    dispatchMapsEvent?: (...args: unknown[]) => void
  }
}

window.ENV = window.ENV || {
  APP_NAME: "Kulture Media Africa",
  DISPLAY_HERO: "false",
  TENANT_ID: 1,
  TENANT_CENTRAL: true,
  TENANT_TEMPLATE: "editorial",
}

window.AlbumsHelper = window.AlbumsHelper || {
  default_image_sqr: "/default-sq1.jpg",
  default_image: "/default-sq2.jpg",
}

window.dispatchMapsEvent = window.dispatchMapsEvent || (() => {})

initReactApp()
