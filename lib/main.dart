import 'package:flutter/material.dart';

import 'runtime/enterprise_http_overrides.dart';
import 'shell/shell_app.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await EnterpriseHttpOverrides.install();
  runApp(const XWorkmateShellApp());
}
