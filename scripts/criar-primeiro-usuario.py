#!/usr/bin/env python3
"""Cria explicitamente o primeiro profissional, sem credenciais padrão em produção."""
import argparse
import base64
import getpass
import hashlib
import os
import secrets
import subprocess
import sys


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--nome', required=True)
    parser.add_argument('--email', required=True)
    parser.add_argument('--container', help='Container PostgreSQL; omitido para usar psql local')
    args = parser.parse_args()
    nome, email = args.nome.strip(), args.email.strip().lower()
    if not nome or len(nome) > 150 or '@' not in email or len(email) > 150:
        parser.error('Informe nome e e-mail válidos (até 150 caracteres).')
    senha = getpass.getpass('Senha do primeiro profissional (mínimo 6 caracteres): ')
    if len(senha) < 6 or senha != getpass.getpass('Confirme a senha: '):
        parser.error('Senha curta ou confirmação diferente.')
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac('sha256', senha.encode('utf-8'), salt, 65536, dklen=32)
    password_hash = base64.b64encode(salt).decode() + ':' + base64.b64encode(digest).decode()

    def literal(value):
        return "'" + value.replace("'", "''") + "'"

    sql = f"""BEGIN;
SET LOCAL standard_conforming_strings=on;
LOCK TABLE public.usuarios IN EXCLUSIVE MODE;
INSERT INTO public.usuarios (nome, email, senha_hash, perfil, ativo, data_cadastro)
SELECT {literal(nome)}, {literal(email)}, {literal(password_hash)}, 'PROFISSIONAL_CLAI', TRUE, CURRENT_DATE
WHERE NOT EXISTS (SELECT 1 FROM public.usuarios)
RETURNING id_usuario;
COMMIT;
"""
    command = ['psql', '-X', '-qAt', '--set', 'ON_ERROR_STOP=1']
    if args.container:
        command = ['docker', 'exec', '-i', args.container, *command,
                   '-U', os.environ.get('PGUSER', 'clai'), '-d', os.environ.get('PGDATABASE', 'claiDB')]
    try:
        result = subprocess.run(command, input=sql, text=True, capture_output=True, check=True)
    except FileNotFoundError:
        sys.exit('Instale o cliente psql ou informe --container com um PostgreSQL local em Docker.')
    except subprocess.CalledProcessError as error:
        # Não imprime a consulta, que contém o hash da credencial.
        sys.exit('Não foi possível criar o usuário. Confira conexão, permissões e migrações do banco.')
    if not result.stdout.strip():
        sys.exit('Já existem usuários no banco; nenhuma conta foi criada.')
    print('Primeiro profissional criado. Use o e-mail informado para entrar.')


if __name__ == '__main__':
    main()
