from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [("lab", "0001_initial")]
    operations = [migrations.RemoveField(model_name="endpoint", name="secret")]
