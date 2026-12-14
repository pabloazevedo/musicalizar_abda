"""WhatsApp message job worker."""

import logging
import time

from app.db.session import SessionLocal
from app.services.whatsapp import get_gateway, process_batch

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("worker")


def main() -> None:
    gateway = get_gateway()
    logger.info("WhatsApp worker started (gateway=%s)", type(gateway).__name__)
    while True:
        try:
            with SessionLocal() as db:
                n = process_batch(db, gateway)
                if n:
                    logger.info("Processed %s jobs", n)
        except Exception:  # noqa: BLE001
            logger.exception("Worker loop error")
        time.sleep(2)


if __name__ == "__main__":
    main()
