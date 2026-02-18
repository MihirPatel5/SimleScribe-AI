# safety check
# python manage.py sync_clinical_data --import production_data.json --update --dry-run

# Actial import
# python manage.py sync_clinical_data --import production_data.json --update

import json
import logging
import os
from datetime import datetime

from core.models import (
    CareCallInstruction,
    GenericTerm,
    Manufacturer,
    NoteTemplate,
    Placeholder,
    PostOperativeInstruction,
    Product,
    Workplace,
)
from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import IntegrityError, transaction
from django.db.models import Prefetch

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Sync clinical structural data from Production to Staging with true simulation and conditional updates."

    def add_arguments(self, parser):
        parser.add_argument("--export", type=str, help="Export data to JSON file")
        parser.add_argument(
            "--import", type=str, dest="import_file", help="Import data from JSON file"
        )
        parser.add_argument(
            "--update",
            action="store_true",
            help="Update existing records (default: skip existing)",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Simulate import with absolute accuracy (rolls back at end)",
        )
        parser.add_argument(
            "--include-workplace",
            action="store_true",
            help="Include workplace-specific structural data",
        )

    def handle(self, *args, **options):
        if options["export"]:
            self.export_data(options["export"], options.get("include_workplace", False))
        elif options["import_file"]:
            self.run_import(options)
        else:
            self.print_help("manage.py", "sync_clinical_data")

    def export_data(self, filepath: str, include_workplace: bool):
        """Export global structural data using natural identifiers."""
        self.stdout.write(f"Exporting global clinical data to {filepath}...")
        filter_kwargs = {} if include_workplace else {"workplace__isnull": True}

        data = {
            "metadata": {
                "exported_at": datetime.now().isoformat(),
                "include_workplace": include_workplace,
                "model_counts": {},
            },
            "Placeholders": [
                {"name": o.name, "tag": o.tag, "type": o.type}
                for o in Placeholder.objects.all()
            ],
            "Manufacturers": [{"name": o.name} for o in Manufacturer.objects.all()],
            "GenericTerms": [{"name": o.name} for o in GenericTerm.objects.all()],
            "Products": [
                {
                    "name": o.name,
                    "manufacturer": o.manufacturer.name if o.manufacturer else None,
                    "categories": [c.name for c in o.category.all()],
                }
                for o in Product.objects.select_related("manufacturer").prefetch_related("category").all()
            ],
            "PostOpInstructions": [
                {
                    "title": o["title"],
                    "procedure_type": o["procedure_type"],
                    "instruction_source": o["instruction_source"],
                    "content": o["content"],
                    "pdf_file": o["pdf_file"],
                    "workplace": o["workplace__name"] if o["workplace__name"] else None,
                }
                for o in PostOperativeInstruction.objects.filter(**filter_kwargs)
                .values(
                    "title",
                    "procedure_type",
                    "instruction_source",
                    "content",
                    "pdf_file",
                    "workplace__name",
                )
            ],
            "CareCallInstructions": [
                {
                    "title": o["title"],
                    "procedure_type": o["procedure_type"],
                    "content": o["content"],
                    "workplace": o["workplace__name"] if o["workplace__name"] else None,
                }
                for o in CareCallInstruction.objects.filter(**filter_kwargs).values(
                    "title", "procedure_type", "content", "workplace__name"
                )
            ],
            "NoteTemplates": [],
        }

        # Handle NoteTemplates with Scope/Workplace logic
        nt_filter = {"is_global_template": True} if not include_workplace else {}
        for obj in (
            NoteTemplate.objects.filter(**nt_filter)
            .select_related("workplace")
            .prefetch_related(
                "placeholders",
                "linked_templates",
                Prefetch(
                    "linked_post_operative_instructions",
                    queryset=PostOperativeInstruction.objects.only("id", "title"),
                ),
                Prefetch(
                    "linked_care_call_instructions",
                    queryset=CareCallInstruction.objects.only("id", "title"),
                ),
            )
        ):
            data["NoteTemplates"].append(
                {
                    "template_name": obj.template_name,
                    "icon": obj.icon,
                    "Template_Category": obj.Template_Category,
                    "trigger_keywords": obj.trigger_keywords,
                    "generic_terms": obj.generic_terms,
                    "on_screen_prompt": obj.on_screen_prompt,
                    "template_content": obj.template_content,
                    "scope": obj.scope,
                    "is_global_template": obj.is_global_template,
                    "workplace": obj.workplace.name if obj.workplace else None,
                    "placeholders": [p.name for p in obj.placeholders.all()],
                    "linked_templates": [t.template_name for t in obj.linked_templates.all()],
                    "linked_post_op": [i.title for i in obj.linked_post_operative_instructions.all()],
                    "linked_care_call": [i.title for i in obj.linked_care_call_instructions.all()],
                }
            )

        with open(filepath, "w") as f:
            json.dump(data, f, indent=2, default=str)
        self.stdout.write(self.style.SUCCESS(f"✅ Exported successfully to {filepath}"))

    def run_import(self, options):
        """Wrapper to handle atomic rollback for Dry Run."""
        try:
            with transaction.atomic():
                self.import_logic(options)
                if options.get("dry_run"):
                    self.stdout.write(
                        self.style.WARNING(
                            "\n🎯 DRY RUN COMPLETE: Rolling back all changes..."
                        )
                    )
                    raise IntegrityError("DryRunRollback")
                else:
                    self.stdout.write(
                        self.style.SUCCESS(
                            "\n✅ LIVE IMPORT COMPLETE: Changes committed."
                        )
                    )
        except IntegrityError as e:
            if str(e) != "DryRunRollback":
                raise

    def import_logic(self, options):
        filepath = options["import_file"]
        update = options.get("update", False)

        if not os.path.exists(filepath):
            self.stdout.write(self.style.ERROR(f"File not found: {filepath}"))
            return

        with open(filepath, "r") as f:
            data = json.load(f)

        stats = {"created": 0, "updated": 0, "skipped": 0, "errors": 0}
        caches = self._build_caches()

        self._import_manufacturers(data, caches, stats)
        self._import_generic_terms(data, caches, stats)
        self._import_placeholders(data, caches, update, stats)
        self._import_products(data, caches, update, stats)
        self._import_post_operative(data, caches, update, stats)
        self._import_care_call(data, caches, update, stats)
        self._import_templates(data, caches, update, stats)

        self._print_stats(stats)

    def _build_caches(self):
        """Build lookup caches to minimize DB hits."""
        caches = {
            "mfg": {o.name: o for o in Manufacturer.objects.all()},
            "cat": {o.name: o for o in GenericTerm.objects.all()},
            "ph": {o.name: o for o in Placeholder.objects.all()},
            "wp": {o.name: o for o in Workplace.objects.all()},
            "prod": {
                (o.name, o.manufacturer_id): o
                for o in Product.objects.select_related("manufacturer")
                .prefetch_related("category")
                .all()
            },
            "instruction": {},
            "template": {},
        }

        for model in [PostOperativeInstruction, CareCallInstruction]:
            # Fetch fields needed for sync comparison, explicitly avoiding auto-timestamps
            # which might be missing in broken Staging schemas
            fields = ["id", "title", "workplace", "content", "procedure_type"]
            if model == PostOperativeInstruction:
                fields.extend(["instruction_source", "pdf_file"])

            for obj in model.objects.only(*fields):
                caches["instruction"][(model, obj.title, obj.workplace_id)] = obj

        return caches

    def _import_manufacturers(self, data, caches, stats):
        for item in data.get("Manufacturers", []):
            obj, created = Manufacturer.objects.get_or_create(name=item["name"])
            caches["mfg"][obj.name] = obj
            stats["created" if created else "skipped"] += 1

    def _import_generic_terms(self, data, caches, stats):
        for item in data.get("GenericTerms", []):
            obj, created = GenericTerm.objects.get_or_create(name=item["name"])
            caches["cat"][obj.name] = obj
            stats["created" if created else "skipped"] += 1

    def _import_placeholders(self, data, caches, update, stats):
        for item in data.get("Placeholders", []):
            name = item.pop("name")
            obj = caches["ph"].get(name)
            created = False

            if not obj:
                obj = Placeholder.objects.create(name=name, **item)
                caches["ph"][name] = obj
                created = True
            elif update:
                # Change detection
                is_changed = False
                for k, v in item.items():
                    if getattr(obj, k) != v:
                        is_changed = True
                        break
                if is_changed:
                    Placeholder.objects.filter(id=obj.id).update(**item)
                    # Update cache object to reflect new state
                    for k, v in item.items():
                        setattr(obj, k, v)

            stats["created" if created else ("updated" if (update and not created and locals().get('is_changed')) else "skipped")] += 1

    def _import_products(self, data, caches, update, stats):
        for item in data.get("Products", []):
            mfg = caches["mfg"].get(item["manufacturer"])
            if mfg:
                # Use cache to find existing product (avoiding SELECT)
                key = (item["name"], mfg.id)
                obj = caches["prod"].get(key)
                created = False

                if not obj:
                    obj = Product.objects.create(name=item["name"], manufacturer=mfg)
                    caches["prod"][key] = obj
                    created = True

                # Optimized M2M Update: Check if changes are actually needed
                target_cats = [
                    caches["cat"][c] for c in item["categories"] if c in caches["cat"]
                ]

                should_update_cats = False
                if created:
                    should_update_cats = True
                elif update:
                    # Compare IDs sets to detect differences without db write
                    # obj.category.all() is cached due to prefetch_related in _build_caches
                    existing_ids = {c.id for c in obj.category.all()}
                    target_ids = {c.id for c in target_cats}
                    if existing_ids != target_ids:
                        should_update_cats = True

                if should_update_cats:
                    obj.category.set(target_cats)
                    stats["created" if created else "updated"] += 1
                elif created:
                    stats["created"] += 1
                else:
                    stats["skipped"] += 1

    def _import_post_operative(self, data, caches, update, stats):
        for item in data.get("PostOpInstructions", []):
            self._import_instruction(
                item,
                PostOperativeInstruction,
                "PostOpInstructions",
                caches,
                update,
                stats,
            )

    def _import_care_call(self, data, caches, update, stats):
        for item in data.get("CareCallInstructions", []):
            self._import_instruction(
                item,
                CareCallInstruction,
                "CareCallInstructions",
                caches,
                update,
                stats,
            )

    def _import_instruction(self, item, model, key_prefix, caches, update, stats):
        wp = caches["wp"].get(item.get("workplace"))
        if item.get("workplace") and not wp:
            return

        title = item.pop("title")
        item.pop("workplace", None)

        pdf_file = item.pop("pdf_file", None)
        if pdf_file:
            item["pdf_file"] = pdf_file

        # Use cache to find existing instruction
        cache_key = (model, title, wp.id if wp else None)
        obj = caches["instruction"].get(cache_key)
        created = False

        if not obj:
            obj = model.objects.create(title=title, workplace=wp, **item)
            caches["instruction"][cache_key] = obj
            created = True
        elif update:
            # Change detection
            is_changed = False
            for k, v in item.items():
                current_val = getattr(obj, k, None)
                if current_val != v:
                    is_changed = True
                    break
            
            if is_changed:
                model.objects.filter(id=obj.id).update(**item)
                # Update cache object for consistency
                for k, v in item.items():
                    setattr(obj, k, v)

        caches["instruction"][f"{key_prefix}:{title}"] = obj
        stats["created" if created else ("updated" if (update and not created and locals().get('is_changed')) else "skipped")] += 1

    def _import_templates(self, data, caches, update, stats):
        # Pass 1: Create Templates
        for item in data.get("NoteTemplates", []):
            wp = caches["wp"].get(item.get("workplace"))
            name = item.pop("template_name")
            m2m_data = {
                k: item.pop(k, [])
                for k in [
                    "placeholders",
                    "linked_templates",
                    "linked_post_op",
                    "linked_care_call",
                ]
            }
            item.pop("workplace", None)

            obj = (
                NoteTemplate.objects.filter(template_name=name, workplace=wp)
                .defer("created_at", "updated_at")
                .first()
            )
            created = False
            is_changed = False

            if not obj:
                obj = NoteTemplate.objects.create(
                    template_name=name, workplace=wp, **item
                )
                created = True
            elif update:
                # Change detection
                for k, v in item.items():
                    if getattr(obj, k, None) != v:
                        is_changed = True
                        break
                
                if is_changed:
                    NoteTemplate.objects.filter(id=obj.id).update(**item)

            caches["template"][name] = (obj, m2m_data)

            # Link non-self references immediately
            obj.placeholders.set(
                [
                    caches["ph"][p]
                    for p in m2m_data["placeholders"]
                    if p in caches["ph"]
                ]
            )
            obj.linked_post_operative_instructions.set(
                [
                    caches["instruction"][f"PostOpInstructions:{t}"]
                    for t in m2m_data["linked_post_op"]
                    if f"PostOpInstructions:{t}" in caches["instruction"]
                ]
            )
            obj.linked_care_call_instructions.set(
                [
                    caches["instruction"][f"CareCallInstructions:{t}"]
                    for t in m2m_data["linked_care_call"]
                    if f"CareCallInstructions:{t}" in caches["instruction"]
                ]
            )

            stats["created" if created else ("updated" if (update and is_changed) else "skipped")] += 1

        # Pass 2: Linked Templates
        for name, (obj, m2m) in caches["template"].items():
            if m2m["linked_templates"]:
                obj.linked_templates.set(
                    [
                        caches["template"][t][0]
                        for t in m2m["linked_templates"]
                        if t in caches["template"]
                    ]
                )

    def _print_stats(self, stats):
        self.stdout.write(f"Summary: {stats}")
