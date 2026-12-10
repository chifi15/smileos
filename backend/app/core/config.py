from pydantic_settings import BaseSettings, SettingsConfigDict
from functools import lru_cache


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Entorno
    environment: str = "development"

    # Base de datos
    database_url: str

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # JWT
    secret_key: str
    access_token_expire_minutes: int = 480  # 8 horas
    refresh_token_expire_days: int = 7
    algorithm: str = "HS256"

    # CORS
    allowed_origins: str = "http://localhost:3000"

    # Oracle Object Storage
    oci_namespace: str = ""
    oci_bucket_name: str = "smileos-media"
    oci_region: str = "us-ashburn-1"
    oci_tenancy_ocid: str = ""
    oci_user_ocid: str = ""
    oci_fingerprint: str = ""
    oci_private_key_path: str = ""

    # OpenAI (v1.0)
    openai_api_key: str = ""

    # Anthropic (análisis de fotos clínicas con IA)
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-sonnet-5-5"

    # Email (Resend)
    resend_api_key: str = ""
    resend_from: str = "SmileOS <onboarding@resend.dev>"

    # Google OAuth
    google_client_id: str = ""
    google_client_secret: str = ""
    frontend_url: str = "https://smileos-six.vercel.app"

    # Platform admin secret (X-Admin-Secret header)
    admin_secret: str = ""
    # Cuenta del administrador de plataforma — siempre ve todos los features
    admin_email: str = "admin@smileos.ni"
    # Correo donde te avisamos cuando una clínica escribe a soporte (vacío = sin aviso por correo)
    support_notify_email: str = ""

    # WhatsApp Cloud API
    whatsapp_token: str = ""
    whatsapp_phone_number_id: str = ""
    whatsapp_verify_token: str = "smileos_wa_verify_2026"
    # Clínica a la que responde el bot (slug). Sin esto, solo responde si hay UNA clínica activa.
    whatsapp_clinic_slug: str = ""
    # App Secret de Meta: si está definido, se exige la firma X-Hub-Signature-256 en el webhook.
    whatsapp_app_secret: str = ""

    # PayPal Suscripciones (cobro automático de planes); vacío = desactivado
    paypal_env: str = "sandbox"  # "sandbox" para pruebas, "live" para cobros reales
    paypal_client_id: str = ""
    paypal_client_secret: str = ""
    paypal_webhook_id: str = ""
    paypal_plan_pro: str = ""     # ID del plan de PayPal (P-...) del plan Pro ($29). Nombre de variable histórico: no se renombra para no tocar Render
    paypal_plan_clinic: str = ""  # ID del plan de PayPal (P-...) del plan Ultra ($59). Nombre de variable histórico

    # Monitoreo de errores (Sentry); vacío = desactivado
    sentry_dsn: str = ""

    # Google Gemini (bot WhatsApp — gratis)
    gemini_api_key: str = ""

    @property
    def paypal_enabled(self) -> bool:
        return bool(self.paypal_client_id and self.paypal_client_secret and self.paypal_webhook_id)

    @property
    def paypal_api_base(self) -> str:
        return "https://api-m.paypal.com" if self.paypal_env == "live" else "https://api-m.sandbox.paypal.com"

    @property
    def paypal_plan_map(self) -> dict[str, str]:
        """ID de plan de PayPal -> plan de smileos."""
        m = {self.paypal_plan_pro: "pro", self.paypal_plan_clinic: "ultra"}
        return {k: v for k, v in m.items() if k}

    @property
    def cors_origins(self) -> list[str]:
        origins = [o.strip() for o in self.allowed_origins.split(",") if o.strip()]
        # La URL del frontend siempre es un origen permitido (así un dominio nuevo no requiere tocar dos variables)
        fe = self.frontend_url.strip().rstrip("/")
        if fe and fe not in origins:
            origins.append(fe)
        return origins

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
