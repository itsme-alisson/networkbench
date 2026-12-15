"""Validate a pasted YANG module and XML locally in the isolated worker."""
import json
import re
import subprocess
from pathlib import Path

from lxml import etree

NC = '{urn:ietf:params:xml:ns:netconf:base:1.0}'


def children(node):
    if (node.text or '').strip() or any((child.tail or '').strip() for child in node):
        raise ValueError(f'Unexpected text in {etree.QName(node).localname}.')
    return list(node)


def unwrap(root):
    """Return document name, yanglint data mode, and modeled nodes."""
    if not root.tag.startswith(NC):
        return 'standalone', 'data', [root]
    kind = etree.QName(root).localname
    if kind in ('rpc', 'rpc-reply'):
        if not root.get('message-id', '').strip():
            raise ValueError(f'{kind} requires a message-id.')
        parts = children(root)
        if len(parts) != 1:
            raise ValueError(f'Expected one child in {kind}.')
        if kind == 'rpc-reply':
            if parts[0].tag != NC + 'data':
                raise ValueError('Only rpc-reply messages containing data are supported.')
            root = parts[0]
        elif parts[0].tag != NC + 'edit-config':
            return 'rpc', 'nc-rpc', [root]
        else:
            kind = 'edit-config'
            fields = children(parts[0])
            tags = [field.tag for field in fields]
            allowed = [NC + key for key in ('target', 'default-operation', 'test-option', 'error-option', 'config')]
            if (not tags or tags[0] != allowed[0] or tags[-1] != allowed[-1]
                    or tags != [tag for tag in allowed if tag in tags]):
                raise ValueError('edit-config requires target, optional edit options, then config.')
            target = children(fields[0])
            if (len(target) != 1 or target[0].tag not in (NC + 'running', NC + 'candidate')
                    or children(target[0])):
                raise ValueError('Use a running or candidate target.')
            options = {
                'default-operation': ('merge', 'replace', 'none'),
                'test-option': ('test-then-set', 'set', 'test-only'),
                'error-option': ('stop-on-error', 'continue-on-error', 'rollback-on-error'),
            }
            for field in fields[1:-1]:
                key = etree.QName(field).localname
                if len(field) or field.text not in options[key]:
                    raise ValueError(f'Invalid edit-config {key}.')
            root = fields[-1]
    if root.tag not in (NC + 'config', NC + 'data'):
        raise ValueError('Expected NETCONF config, data, rpc or rpc-reply.')
    nodes = children(root)
    if not nodes:
        raise ValueError('No modeled XML elements to validate.')
    return kind, 'config' if root.tag == NC + 'config' else 'data', nodes


def validate(model, xml):
    if not model.strip():
        raise ValueError('Enter a YANG module.')
    Path('model.yang').write_text(model)
    command = ['yanglint', '-D', '-D', '-Q']
    kind = 'YANG module'
    if xml.strip():
        if re.search(r'<!\s*(DOCTYPE|ENTITY)', xml, re.I):
            raise ValueError('XML document types and entities are disabled.')
        parser = etree.XMLParser(resolve_entities=False, no_network=True,
                                 remove_comments=True, remove_pis=True, encoding='UTF-8')
        root = etree.fromstring(xml.encode(), parser)
        kind, mode, nodes = unwrap(root)
        if any(NC + 'operation' in node.attrib for node in root.iter()):
            raise ValueError('Partial NETCONF operations require datastore context. Supply a complete configuration.')
        Path('payload.xml').write_bytes(b'\n'.join(etree.tostring(node, encoding='UTF-8', with_tail=False)
                                                 for node in nodes))
        command.extend(['-t', mode, 'model.yang', 'payload.xml'])
    else:
        command.append('model.yang')
    try:
        check = subprocess.run(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                               stderr=subprocess.PIPE, timeout=1.8)
    except FileNotFoundError:
        raise ValueError('Install yanglint or rebuild the NetworkBench container.') from None
    except subprocess.TimeoutExpired:
        raise ValueError('YANG validation exceeded the time limit.') from None
    if check.returncode:
        raise ValueError(check.stderr.decode(errors='replace').strip() or 'YANG validation failed.')
    return json.dumps({'valid': True, 'document': kind}, indent=2)
